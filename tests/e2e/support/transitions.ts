import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, type TestInfo } from '@playwright/test'
import jpeg from 'jpeg-js'
import { viewportWidth } from './layout'
import { analyseFrames, type Box, type Frame } from '../../support/frames'

export interface TransitionCheck {
  expectedMs: number
  slackMs?: number
  still?: Record<string, string>
  photos?: string[]
  tailMs?: number
  timed?: boolean
  throughAnotherPage?: boolean
  throughDark?: boolean
  startsInLowLight?: boolean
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
  return (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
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

function photoStats(image: { width: number; height: number; data: Uint8Array }, shot: Shot) {
  const stats = shot.photos.map((box) => {
    const area = scaled(box, shot.scale)
    return area ? regionStats(image, area) : { mean: 0, spread: 0 }
  })
  return { photos: stats.map((s) => s.spread), photoLevels: stats.map((s) => s.mean) }
}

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
    ...photoStats(image, shot),
  }
}

type Counted = Window & { openTransitions?: number }

const countTransitions = (page: Page) =>
  page.evaluate(() => {
    const counted = window as Counted
    if (counted.openTransitions !== undefined) return
    counted.openTransitions = 0
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) => {
      const transition = start(update)
      counted.openTransitions = (counted.openTransitions ?? 0) + 1
      void transition.finished.finally(() => {
        counted.openTransitions = (counted.openTransitions ?? 1) - 1
      })
      return transition
    }
  })

const UNPAINTED = 5 / 255

const idle = (page: Page) =>
  page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  )

const measure = (page: Page, check: TransitionCheck) =>
  page.evaluate(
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
        dissolving:
          ((window as Counted).openTransitions ?? 0) > 0 ||
          document
            .getAnimations()
            .some((a) =>
              (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'),
            ),
      }
    },
    { still: check.still ?? {}, photos: check.photos ?? [] },
  )

async function boxes(page: Page, check: TransitionCheck): Promise<Measured> {
  try {
    return await measure(page, check)
  } catch (error) {
    if (!String(error).includes('Execution context was destroyed')) throw error
    await page.waitForLoadState('domcontentloaded')
    return measure(page, check)
  }
}

async function shoot(page: Page, t0: number, check: TransitionCheck): Promise<Shot> {
  const t = Date.now() - t0
  const [buf, measured] = await Promise.all([
    page.screenshot({
      type: 'jpeg',
      quality: 50,
      scale: 'css',
      animations: 'allow',
      timeout: 5000,
    }),
    boxes(page, check),
  ])
  return { t, buf, scale: 1, unseen: measured.dissolving, ...measured }
}

const photosLoaded = async (page: Page, check: TransitionCheck) => {
  const selectors = check.photos ?? []
  await page.waitForFunction(
    (list) =>
      list.every((selector) =>
        [...document.querySelectorAll<HTMLImageElement>(selector)].every((image) => image.complete),
      ),
    selectors,
  )
  await page.evaluate((list) => {
    const images = list.flatMap((selector) => [
      ...document.querySelectorAll<HTMLImageElement>(selector),
    ])
    return Promise.all(images.map((image) => image.decode().catch(() => undefined)))
  }, selectors)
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
  await countTransitions(page)
  const t0 = Date.now()
  shots.push(await shoot(page, t0, check))
  const acted = act()
  const until = check.expectedMs + (check.tailMs ?? 500)
  const unpainted = (shot: Shot) => Math.min(...toFrame(shot).cells) < UNPAINTED
  const confirmed = async () => {
    const shot = await settledShot(page, t0, check)
    if (!unpainted(shot)) return [shot]
    const again = await settledShot(page, t0, check)
    return unpainted(again) ? [shot, again] : [again]
  }
  while (Date.now() - t0 < until) shots.push(...(await confirmed()))
  await acted
  await photosLoaded(page, check)
  await idle(page)
  shots.push(await settledShot(page, t0, check))
  return shots.map((shot, i) => ({
    ...shot,
    unseen: shots.slice(Math.max(0, i - 1), i + 2).some((near) => near.dissolving),
  }))
}

async function screencast(page: Page, act: () => Promise<unknown>, check: TransitionCheck) {
  const width = viewportWidth(page)
  const session = await page.context().newCDPSession(page)
  const presented: { at: number; buf: Buffer; width: number }[] = []
  const onFrame = (frame: {
    data: string
    sessionId: number
    metadata: { timestamp?: number; deviceWidth: number }
  }) => {
    const buf = Buffer.from(frame.data, 'base64')
    presented.push({
      at: (frame.metadata.timestamp ?? 0) * 1000,
      buf,
      width: frame.metadata.deviceWidth,
    })
    void session.send('Page.screencastFrameAck', { sessionId: frame.sessionId })
  }
  session.on('Page.screencastFrame', onFrame)
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 50, maxWidth: width })
  await expect.poll(() => presented.length).toBeGreaterThan(0)
  await idle(page)
  const before = await settledShot(page, Date.now(), check)
  const measured: (Measured & { at: number })[] = []
  const t0 = Date.now()
  const acted = act()
  const until = check.expectedMs + (check.tailMs ?? 500)
  while (Date.now() - t0 < until) measured.push({ at: Date.now(), ...(await boxes(page, check)) })
  await acted
  session.off('Page.screencastFrame', onFrame)
  await session.send('Page.stopScreencast')
  await session.detach()
  await photosLoaded(page, check)
  await idle(page)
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
  const chromium = page.context().browser()?.browserType().name() === 'chromium'
  await idle(page)
  const shots = chromium
    ? await screencast(page, act, check)
    : await screenshotLoop(page, act, check)

  const problems = analyseFrames(shots.map(toFrame), {
    expectedMs: check.expectedMs,
    slackMs: check.slackMs,
    timed: chromium && check.timed !== false,
    throughAnotherPage: check.throughAnotherPage,
    throughDark: check.throughDark,
    startsInLowLight: check.startsInLowLight,
  })
  if (problems.length) {
    const dir = testInfo.outputPath('frames')
    mkdirSync(dir, { recursive: true })
    shots.forEach((shot) => {
      writeFileSync(join(dir, `${String(shot.t).padStart(5, '0')}ms.jpg`), shot.buf)
    })
    writeFileSync(join(dir, 'problems.txt'), problems.join('\n'))
  }
  return problems
}
