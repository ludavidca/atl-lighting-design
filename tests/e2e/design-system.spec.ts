import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Request } from '@playwright/test'
import { box, overflowing, viewportWidth } from './support/layout'
import { recordTransition } from './support/transitions'
import { DEV, PREVIEW } from './support/servers'

const live = '.site > .site-header'
const isPhone = (page: Page) => viewportWidth(page) < 761

test.describe('layout', () => {
  for (const path of ['/', '/cn/']) {
    test(`T003-2 the built page ${path} does not scroll sideways`, async ({ page }) => {
      await page.goto(path)
      expect(await overflowing(page)).toEqual([])
    })
  }

  test(
    'the page column keeps one left edge, with the facts beside the text',
    { tag: '@phone' },
    async ({ page }) => {
      await page.goto(`${DEV}/dev/components`)
      const column = page.locator('.page-column.project')
      const left = async (selector: string) => (await box(column.locator(selector))).x
      const edge = await left('.sample-title')
      expect(await left('.sample-photo')).toBeCloseTo(edge, 0)
      expect(await left('.info')).toBeCloseTo(edge, 0)
      expect(await left('.facts')).toBeCloseTo(edge, 0)
      const facts = await box(column.locator('.facts'))
      const body = await box(column.locator('.body'))
      if (isPhone(page)) {
        expect(await left('.body')).toBeCloseTo(edge, 0)
        expect(body.y).toBeGreaterThanOrEqual(facts.y + facts.height)
      } else {
        expect(body.x).toBeGreaterThan(facts.x + facts.width - 1)
        expect(Math.abs(body.y - facts.y)).toBeLessThan(2)
      }
    },
  )
})

test.describe('header', () => {
  test('the current section is red and marked for screen readers', async ({ page }) => {
    test.skip(isPhone(page), 'the words sit in the menu on phones')
    await page.goto(`${DEV}/dev/components`)
    const current = page.locator('.frame').first().locator('.nav a[aria-current="page"]')
    await expect(current).toHaveText('Projects')
    await expect(current).toHaveCSS('color', 'rgb(217, 18, 20)')
    await expect(page.locator('.frame').first().locator('.nav a:not(.on)').first()).toHaveCSS(
      'color',
      'rgba(236, 232, 225, 0.74)',
    )
  })

  test(
    'on phones the logo shows only ATL and the words move to a menu',
    { tag: '@phone' },
    async ({ page }) => {
      test.skip(!isPhone(page), 'phone only')
      await page.goto(`${DEV}/dev/components`)
      expect((await box(page.locator(`${live} .logo img`))).width).toBe(55)
      await expect(page.locator(`${live} .nav`)).toBeHidden()
      await expect(page.locator(`${live} .bar .language-switch`)).toBeHidden()
      await expect(page.locator(`${live} .burger`)).toBeVisible()
    },
  )

  test(
    'the phone menu opens and closes without a flash, with Esc or its button, and gives focus back',
    { tag: '@phone' },
    async ({ page }, testInfo) => {
      test.skip(!isPhone(page), 'phone only')
      await page.goto(`${DEV}/dev/components`)
      await page.waitForLoadState('networkidle')
      const burger = page.locator('.frame').first().locator('.burger')
      const opened = await recordTransition(
        page,
        () => burger.click(),
        { expectedMs: 320 },
        testInfo,
      )
      expect(opened).toEqual([])
      const menu = page.locator('dialog[open]')
      await expect(menu).toBeVisible()
      await expect(menu.locator('.links a')).toHaveCount(4)
      await expect(menu.locator('.links a').first()).toBeFocused()
      await expect(menu.locator('a[aria-current="page"]')).toHaveCSS('color', 'rgb(217, 18, 20)')
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
      await expect(burger).toBeFocused()
      await burger.click()
      await page.waitForFunction(() =>
        document.getAnimations().every((animation) => animation.playState !== 'running'),
      )
      const closed = await recordTransition(
        page,
        () => page.locator('dialog[open] .close').click(),
        { expectedMs: 160 },
        testInfo,
      )
      expect(closed).toEqual([])
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      await expect(burger).toBeFocused()
    },
  )

  test('the header leaves on the way down and comes back on the way up', async ({ page }) => {
    await page.goto(`${DEV}/dev/components`)
    const header = page.locator(live)
    const scrollBy = (y: number) =>
      page.evaluate((by) => {
        window.scrollBy(0, by)
      }, y)
    await scrollBy(900)
    await expect(header).toHaveClass(/gone/)
    await expect(header).toHaveClass(/over/)
    await scrollBy(-200)
    await expect(header).not.toHaveClass(/gone/)
  })

  test('the search slot sits in the header bar before the language switch', async ({ page }) => {
    test.skip(isPhone(page), 'the language switch sits in the menu on phones')
    await page.goto(`${DEV}/dev/components`)
    const frame = page.locator('.frame').first()
    const slot = await box(frame.locator('.slot-mark'))
    const language = await box(frame.locator('.bar .language-switch'))
    const header = await box(frame.locator('.site-header'))
    expect(slot.x + slot.width).toBeLessThan(language.x)
    expect(slot.y).toBeGreaterThanOrEqual(header.y)
  })
})

test.describe('motion', () => {
  test('T003-4 with reduce motion nothing animates and everything shows', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto(`${DEV}/dev/reveal`)
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    for (const part of await page.locator('[data-reveal], [data-reveal] > *').all())
      await expect(part).toHaveCSS('opacity', '1')
    await page.locator('.site-main a.link').click()
    await expect(page).toHaveURL(/dev\/components/)
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    await context.close()
  })

  test('T003-5 with JavaScript off the reveal leaves nothing hidden', async ({
    browser,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto(`${DEV}/dev/reveal`)
    const parts = page.locator('[data-reveal], [data-reveal] > *')
    expect(await parts.count()).toBeGreaterThan(8)
    for (const part of await parts.all()) {
      await expect(part).toBeVisible()
      await expect(part).toHaveCSS('opacity', '1')
    }
    await context.close()
  })
})

test.describe('accessibility', () => {
  for (const path of ['/dev/components', '/cn/dev/components', '/dev/reveal']) {
    test(
      `T003-6 no serious problems on ${path}`,
      { tag: path === '/dev/components' ? '@phone' : [] },
      async ({ page }) => {
        await page.goto(DEV + path)
        await page.waitForLoadState('networkidle')
        const scan = async () => {
          await page.waitForFunction(() =>
            document.getAnimations().every((animation) => animation.playState !== 'running'),
          )
          return (
            await new AxeBuilder({ page }).exclude('nuxt-devtools-frame').analyze()
          ).violations
            .filter((v) => v.impact === 'serious' || v.impact === 'critical')
            .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
        }
        expect(await scan()).toEqual([])
        if (isPhone(page)) {
          await page.locator('.site > .site-header .burger').click()
          await expect(page.locator('dialog[open]')).toBeVisible()
          expect(await scan()).toEqual([])
        }
      },
    )
  }
})

test.describe('built site', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'same in every browser')

  test('the development pages are not in the built site', async ({ page }) => {
    for (const path of ['/dev/components', '/cn/dev/components', '/dev/reveal']) {
      const response = await page.request.get(path)
      expect(response.status(), path).toBe(404)
    }
  })

  test('the favicon is the single A and is linked', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('link[rel="icon"][type="image/png"]')).toHaveAttribute(
      'href',
      '/favicon.png',
    )
    for (const path of ['/favicon.png', '/favicon.ico', '/apple-touch-icon.png'])
      expect((await page.request.get(path)).status(), path).toBe(200)
  })

  test('a Chinese page loads its fonts from our own site within 1.5 MB, and an English page loads no Chinese font', async ({
    context,
  }) => {
    const outside: string[] = []
    context.on('request', (request) => {
      if (!request.url().startsWith(PREVIEW)) outside.push(request.url())
    })
    const visit = async (path: string) => {
      const page = await context.newPage()
      const fonts: Request[] = []
      page.on('requestfinished', (request) => {
        if (request.resourceType() === 'font') fonts.push(request)
      })
      await page.goto(path, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)
      const loaded = await page.evaluate(() =>
        [...document.fonts]
          .filter((face) => face.status === 'loaded')
          .map((face) => `${face.family} ${face.weight}`),
      )
      const sizes = await Promise.all(fonts.map((request) => request.sizes()))
      return {
        loaded,
        urls: fonts.map((request) => request.url()),
        bytes: sizes.reduce((sum, size) => sum + size.responseBodySize, 0),
      }
    }

    const english = await visit('/')
    expect(english.urls.filter((url) => /noto/i.test(url))).toEqual([])

    const chinese = await visit('/cn/news')
    expect(chinese.loaded).toEqual(
      expect.arrayContaining(['Noto Serif SC 500', 'Noto Sans SC 400', 'Noto Sans SC 500']),
    )
    expect(chinese.bytes).toBeLessThan(1_500_000)
    expect(outside).toEqual([])
  })
})
