import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page, TestInfo } from '@playwright/test'
import jpeg from 'jpeg-js'
import { analyseFrames, type Box, type Frame } from '../../support/frames'

export interface TransitionCheck {
  expectedMs: number
  slackMs?: number
  still?: Record<string, string>
  photos?: string[]
  tailMs?: number
}

interface Measured {
  still: Record<string, Box | null>
  photos: (Box | null)[]
  dissolving: boolean
}

interface Shot extends Measured {
  t: number
  buf: Buffer
  scale: number
  unseen: boolean
}

const GRID = 4

function luminance(data: Uint8Array, i: number) {
  return (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!) / 255
}

function regionStats(image: { width: number; height: number; data: Uint8Array }, box: Box) {
  const x0 = Math.max(0, Math.floor(box.x))
  const y0 = Math.max(0, Math.floor(box.y))
  const x1 = Math.min(image.width, Math.ceil(box.x + box.width))
  const y1 = Math.min(image.height, Math.ceil(box.y + box.height))
  let sum = 0
  let squares = 0
  let count = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const value = luminance(image.data, (y * image.width + x) * 4)
      sum += value
      squares += value * value
      count++
    }
  }
  if (!count) return { mean: 0, spread: 0 }
  const mean = sum / count
  return { mean, spread: Math.sqrt(Math.max(0, squares / count - mean * mean)) }
}

const scaled = (box: Box | null, k: number) =>
  box && { x: box.x * k, y: box.y * k, width: box.width * k, height: box.height * k }

function toFrame(shot: Shot): Frame {
  const image = jpeg.decode(shot.buf, { useTArray: true })
  const cells: number[] = []
  const w = image.width / GRID
  const h = image.height / GRID
  for (let row = 0; row < GRID; row++)
    for (let col = 0; col < GRID; col++)
      cells.push(regionStats(image, { x: col * w, y: row * h, width: w, height: h }).mean)
  const whole = regionStats(image, { x: 0, y: 0, width: image.width, height: image.height })
  return {
    t: shot.t,
    cells,
    spread: whole.spread,
    still: shot.still,
    unseen: shot.unseen,
    photos: shot.photos.map((box) => {
      const area = scaled(box, shot.scale)
      return area ? regionStats(image, area).spread : 0
    }),
  }
}

async function boxes(page: Page, check: TransitionCheck): Promise<Measured> {
  const none = {
    still: Object.fromEntries(Object.keys(check.still ?? {}).map((name) => [name, null])),
    photos: (check.photos ?? []).map(() => null),
    dissolving: false,
  }
  const late = new Promise<Measured>((resolve) => setTimeout(() => resolve(none), 1000))
  const measured = page
    .evaluate(
      ({ still, photos }) => {
        const box = (selector: string) => {
          const el = document.querySelector(selector)
          if (!el) return null
          const r = el.getBoundingClientRect()
          return { x: r.x, y: r.y, width: r.width, height: r.height }
        }
        return {
          still: Object.fromEntries(Object.entries(still).map(([name, s]) => [name, box(s)])),
          photos: photos.map(box),
          dissolving: document
            .getAnimations()
            .some((a) =>
              (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'),
            ),
        }
      },
      { still: check.still ?? {}, photos: check.photos ?? [] },
    )
    .catch(() => none)
  return Promise.race([measured, late])
}

async function shoot(page: Page, t0: number, check: TransitionCheck): Promise<Shot> {
  const t = Date.now() - t0
  const [buf, measured] = await Promise.all([
    page.screenshot({
      type: 'jpeg',
      quality: 50,
      scale: 'css',
      animations: 'allow',
      timeout: 2000,
    }),
    boxes(page, check),
  ])
  return { t, buf, scale: 1, unseen: measured.dissolving, ...measured }
}

async function settledShot(page: Page, t0: number, check: TransitionCheck): Promise<Shot> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await shoot(page, t0, check)
    } catch (error) {
      if (attempt === 3) throw error
      await page.waitForTimeout(100)
    }
  }
}

async function screenshotLoop(page: Page, act: () => Promise<unknown>, check: TransitionCheck) {
  const shots: Shot[] = []
  await page.screenshot({ type: 'jpeg', quality: 50, scale: 'css' })
  const t0 = Date.now()
  shots.push(await shoot(page, t0, check))
  const acted = act()
  const until = check.expectedMs + (check.tailMs ?? 500)
  while (Date.now() - t0 < until) {
    const shot = await shoot(page, t0, check).catch(() => undefined)
    if (shot) shots.push(shot)
  }
  await acted
  shots.push(await settledShot(page, t0, check))
  return shots.map((shot, i) => ({
    ...shot,
    unseen: [shots[i - 1], shot, shots[i + 1]].some((near) => near?.dissolving),
  }))
}

async function screencast(page: Page, act: () => Promise<unknown>, check: TransitionCheck) {
  const width = page.viewportSize()!.width
  const session = await page.context().newCDPSession(page)
  const presented: { at: number; buf: Buffer; width: number }[] = []
  session.on('Page.screencastFrame', (frame) => {
    const buf = Buffer.from(frame.data, 'base64')
    presented.push({ at: frame.metadata.timestamp! * 1000, buf, width: frame.metadata.deviceWidth })
    session.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
  })
  const before = await shoot(page, Date.now(), check)
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 50, maxWidth: width })
  const measured: (Measured & { at: number })[] = []
  const t0 = Date.now()
  const acted = act()
  const until = check.expectedMs + (check.tailMs ?? 500)
  while (Date.now() - t0 < until) measured.push({ at: Date.now(), ...(await boxes(page, check)) })
  await acted
  await session.send('Page.stopScreencast')
  await session.detach()
  const after = await settledShot(page, t0, check)

  const during = presented
    .filter((frame) => frame.at > t0)
    .map((frame): Shot => {
      const near = measured.reduce((best, m) =>
        Math.abs(m.at - frame.at) < Math.abs(best.at - frame.at) ? m : best,
      )
      const image = jpeg.decode(frame.buf, { useTArray: true })
      return {
        t: Math.round(frame.at - t0),
        buf: frame.buf,
        scale: image.width / (frame.width || width),
        still: near.still,
        photos: near.photos,
        dissolving: near.dissolving,
        unseen: false,
      }
    })
  return [{ ...before, t: 0, unseen: false }, ...during, { ...after, unseen: false }]
}

export async function recordTransition(
  page: Page,
  act: () => Promise<unknown>,
  check: TransitionCheck,
  testInfo: TestInfo,
) {
  const shots =
    page.context().browser()?.browserType().name() === 'chromium'
      ? await screencast(page, act, check)
      : await screenshotLoop(page, act, check)

  const problems = analyseFrames(shots.map(toFrame), {
    expectedMs: check.expectedMs,
    slackMs: check.slackMs,
  })
  if (problems.length) {
    const dir = testInfo.outputPath('frames')
    mkdirSync(dir, { recursive: true })
    shots.forEach((shot) =>
      writeFileSync(join(dir, `${String(shot.t).padStart(5, '0')}ms.jpg`), shot.buf),
    )
    writeFileSync(join(dir, 'problems.txt'), problems.join('\n'))
  }
  return problems
}
