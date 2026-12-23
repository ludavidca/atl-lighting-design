import { expect, test, type Page } from '@playwright/test'
import {
  OUT,
  SOFT,
  find,
  motions,
  recordMotion,
  settled,
  watchMotion,
  watchMotionFromLoad,
  type Motion,
} from './support/motion'
import { DEV } from './support/servers'

const calm = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity,
      ),
  )

const frame = (page: Page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )

const runningInAbout = (page: Page) =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running')
        .map((a) => (a.effect as KeyframeEffect | null)?.target)
        .filter((n): n is Element => !!n?.closest('.about')).length,
  )

async function scrollThrough(page: Page, direction: 'down' | 'up') {
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  const stops = Array.from({ length: Math.ceil(height / 200) + 1 }, (_, n) => n * 200)
  const played: number[] = []
  for (const top of direction === 'down' ? stops : stops.reverse()) {
    await page.evaluate((y) => {
      window.scrollTo({ top: y, behavior: 'instant' })
    }, top)
    await frame(page)
    played.push(await runningInAbout(page))
  }
  return played
}

const fades = (list: Motion[]) =>
  find(list, '.slide', 'opacity').sort((a, b) => (a.to ?? '').localeCompare(b.to ?? ''))

const timing = (list: Motion[]) =>
  list.map(({ duration, delay, easing }) => [duration, delay, easing])

const currentSlide = (page: Page) =>
  page.locator('.slideshow .slide.current img').getAttribute('src')

async function openStill(page: Page, url = '/') {
  await page.clock.install()
  await page.goto(url)
  await expect(page.locator('.slideshow')).not.toHaveClass(/arriving/)
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
  await calm(page)
}

test('the page fades in, then the first photo rises out of the dark, on the first load only', async ({
  page,
}) => {
  await watchMotionFromLoad(page)
  await page.goto('/')
  await expect(page.locator('.slideshow')).not.toHaveClass(/arriving/)
  await calm(page)
  const arrival = find(await motions(page), '.slide', 'filter')
  expect(arrival.map((m) => [m.target.includes('.current'), m.property, m.from, m.to])).toEqual([
    [true, 'filter,opacity', 'brightness(0.15) contrast(1.3)', 'brightness(1) contrast(1)'],
  ])
  expect(timing(arrival)).toEqual([[1280, 0, OUT]])
  const [page_] = find(await motions(page), 'div.site', 'opacity')
  expect(page_).toMatchObject({ duration: 300, easing: 'ease', from: '0', to: '1' })
  expect(arrival[0].start - page_.start).toBeGreaterThanOrEqual(30)

  await page.locator('.site-header a[href$="/projects"]').first().click()
  await expect(page).toHaveURL(/\/projects$/)
  await calm(page)
  await watchMotion(page)
  await page.locator('.site-header .logo').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.slideshow .slide.current')).toBeVisible()
  await calm(page)
  expect(find(await motions(page), '.slide', 'filter')).toEqual([])
})

test('the slideshow crossfades to the next photo six seconds after motion is allowed', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openStill(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(page.locator('.slideshow .pause')).toBeVisible()
  const first = await currentSlide(page)
  await page.clock.runFor(5999)
  expect(await currentSlide(page)).toBe(first)

  await watchMotion(page)
  await page.clock.runFor(1)
  await expect(page.locator('.slideshow .slide.current img')).not.toHaveAttribute(
    'src',
    first ?? '',
  )
  await page.clock.runFor(100)
  await calm(page)
  const fade = fades(await motions(page))
  expect(fade.map((m) => [m.property, m.to])).toEqual([
    ['opacity', '0'],
    ['opacity', '1'],
  ])
  expect(timing(fade)).toEqual([
    [640, 0, SOFT],
    [640, 0, SOFT],
  ])
})

test('the arrows step both ways in a quicker crossfade', async ({ page }) => {
  await openStill(page)
  for (const arrow of ['.next', '.previous', '.previous']) {
    const before = await currentSlide(page)
    await watchMotion(page)
    await page.locator(`.slideshow ${arrow}`).click()
    await expect(page.locator('.slideshow .slide.current img')).not.toHaveAttribute(
      'src',
      before ?? '',
    )
    await page.clock.runFor(100)
    await calm(page)
    const fade = fades(await motions(page))
    expect(fade.map((m) => [arrow, m.to, ...timing([m])[0]])).toEqual([
      [arrow, '0', 320, 0, SOFT],
      [arrow, '1', 320, 0, SOFT],
    ])
  }
})

test('the old caption fades out before the new one fades in', async ({ page }) => {
  await openStill(page, `${DEV}/`)
  const caption = page.locator('.slideshow .caption')
  await expect(caption).toHaveAttribute('href', /fangxia-hotel/)
  await watchMotion(page)
  await page.locator('.slideshow .previous').click()
  await expect(caption.last()).toHaveAttribute('href', /han-culture-museum/)
  await page.clock.runFor(100)
  await calm(page)
  const list = await motions(page)
  expect(timing(find(list, 'caption-leave', 'opacity'))).toEqual([[160, 0, 'linear']])
  expect(timing(find(list, 'caption-enter', 'opacity'))).toEqual([[320, 160, 'linear']])
})

test('Our Company arrives scene by scene as it is met from above, and climbing back plays nothing', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('.slideshow')).not.toHaveClass(/arriving/)
  await page.locator('.slideshow .pause').click()
  await page.mouse.move(0, 0)
  await calm(page)
  await watchMotion(page)
  const down = await scrollThrough(page, 'down')
  await calm(page)
  const list = await motions(page)

  const values = await page.locator('.values li').count()
  const intro = await page.locator('.company .intro p').count()
  const lead = await page
    .locator('.designers .lead > *')
    .evaluateAll((nodes) =>
      nodes.map(
        (n) => `${n.tagName.toLowerCase()}${[...n.classList].map((c) => `.${c}`).join('')}`,
      ),
    )
  const staggered = 'a step of 80ms'
  const ruleSteps: Record<string, number> = { 'li::before': 0, h3: 120, p: 200 }
  const withoutSceneStagger = (target: string, delay: number) => {
    if (lead.includes(target) && delay % 80 === 0 && delay <= 300) return staggered
    if (!(target in ruleSteps)) return delay
    const base = ruleSteps[target]
    return [0, 150, 300].includes(delay - base) ? base : delay
  }
  const rise = (target: string, delay: number | string = 0) => [
    target,
    'transform,opacity',
    'translateY(14px)',
    'none',
    640,
    delay,
    OUT,
  ]
  const fade = (target: string, from: string, to: string, duration: number, delay = 0) => [
    target,
    'opacity',
    from,
    to,
    duration,
    delay,
    SOFT,
  ]
  const draw = (target: string) => [target, 'transform', 'scaleX(0)', 'scaleX(1)', 900, 0, SOFT]
  expect(down[0]).toBe(0)
  expect(down.some((n) => n > 0)).toBe(true)
  const seen = list
    .filter((m) => !/^(header|span)/.test(m.target))
    .map((m) => [
      `${m.target}${m.pseudo ?? ''}`,
      m.property,
      m.from,
      m.to,
      m.duration,
      withoutSceneStagger(`${m.target}${m.pseudo ?? ''}`, m.delay),
      m.easing,
    ])
  expect(seen.filter(([target]) => target === 'i')).toEqual([
    fade('i', '1', '0', 900),
    fade('i', '1', '0', 900, 260),
    fade('i', '1', '0', 900, 520),
  ])
  expect(seen.filter(([target]) => target !== 'i')).toEqual([
    rise('h1'),
    ...Array.from({ length: intro }, (_, n) => rise('p', (n + 1) * 90)),
    fade('img', '1', '0', 1600, 160),
    rise('h2'),
    ...Array.from({ length: values }, () => [
      draw('li::before'),
      rise('h3', 120),
      rise('p', 200),
    ]).flat(),
    rise('h2'),
    fade('div.frame', '0.12', '1', 1200),
    ...lead.map((target) => rise(target, staggered)),
    draw('dl.figures::before'),
    rise('div', 120),
    rise('div', 240),
    rise('div', 360),
  ])

  expect((await scrollThrough(page, 'up')).every((n) => n === 0)).toBe(true)
})

test('hovering a values tile dims the other two', async ({ page }) => {
  await page.goto('/')
  await page.locator('.values-art').scrollIntoViewIfNeeded()
  await calm(page)
  await watchMotion(page)
  await page.locator('.values-art .tile').nth(1).hover()
  await calm(page)
  const dim = find(await motions(page), /^i\b/, 'opacity')
  expect(dim.map((m) => m.to)).toEqual(['0.68', '0.68'])
  await expect(page.locator('.values-art .tile').nth(1).locator('[data-shade]')).not.toHaveClass(
    /dim/,
  )
  expect(timing(dim)).toEqual([
    [320, 0, SOFT],
    [320, 0, SOFT],
  ])

  await watchMotion(page)
  await page.mouse.move(0, 0)
  await calm(page)
  const back = find(await motions(page), /^i\b/, 'opacity')
  expect(back.map((m) => m.to)).toEqual(['0', '0'])
  expect(timing(back)).toEqual([
    [640, 0, SOFT],
    [640, 0, SOFT],
  ])
})

test('with reduced motion Home and Our Company show without any motion or pause button', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await watchMotionFromLoad(page)
  await page.goto('/')
  await expect(page.locator('.slideshow .slide.current')).toBeVisible()
  await scrollThrough(page, 'down')
  expect(await motions(page)).toEqual([])
  await expect(page.locator('.slideshow .pause')).toHaveCount(0)
})

test('a language switch keeps the photo and the pause, and coming back to Home returns to the photo left', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('.slideshow')).not.toHaveClass(/arriving/)
  await page.locator('.slideshow .next').click()
  await page.locator('.slideshow .next').click()
  await page.locator('.slideshow .pause').click()
  const left = await currentSlide(page)
  await page.locator('.site > .site-header .language-switch').first().click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  expect(await currentSlide(page)).toBe(left)
  await expect(page.locator('.slideshow .pause i')).toHaveClass(/play/)
  await page.locator('.site-header a[href$="/projects"]').first().click()
  await expect(page).toHaveURL(/\/projects$/)
  const back = await recordMotion(page, async () => {
    await page.locator('.site-header .logo').click()
    await expect(page.locator('.slideshow .slide.current')).toBeVisible()
    await settled(page)
  })
  expect(await currentSlide(page)).toBe(left)
  expect(find(back, 'caption-enter', 'opacity')).toEqual([])
})
