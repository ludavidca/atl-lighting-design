import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Request } from '@playwright/test'
import { box, overflowing, viewportWidth } from './support/layout'
import { find, OUT, recordMotion, settled, SOFT, type Motion } from './support/motion'
import { DEV, PREVIEW } from './support/servers'

const live = '.site > .site-header'
const isPhone = (page: Page) => viewportWidth(page) < 761
const timing = (list: Motion[], property: string) =>
  find(list, /./, property).map((m) => [m.target, m.duration, m.delay, m.easing])
const scrollTo = (page: Page, y: number) =>
  page.evaluate(
    (to) =>
      new Promise<void>((resolve) => {
        addEventListener(
          'scroll',
          () => {
            requestAnimationFrame(() => {
              resolve()
            })
          },
          { once: true },
        )
        window.scrollTo(0, to)
      }),
    y,
  )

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

test('selected text keeps its own colour on a see-through logo red', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'same in every browser')
  await page.goto(`${DEV}/contact`)
  const heading = page.locator('main h1')
  const selected = await heading.evaluate((el) => ({
    own: getComputedStyle(el).color,
    color: getComputedStyle(el, '::selection').color,
    background: getComputedStyle(el, '::selection').backgroundColor,
  }))
  expect(selected.color).toBe(selected.own)
  expect(selected.background).toBe('rgba(229, 13, 20, 0.4)')
})

test.describe('header', () => {
  test('the current section is red and marked for screen readers', async ({ page }) => {
    test.skip(isPhone(page), 'the words sit in the menu on phones')
    await page.goto(`${DEV}/dev/components`)
    const current = page.locator('.frame').first().locator('.nav a[aria-current="page"]')
    await expect(current).toHaveText('Projects')
    await expect(current).toHaveCSS('color', 'rgb(229, 13, 20)')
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
    'the phone menu fades in with its links after it, fades out in 160ms, closes with Esc or its button, and gives focus back',
    { tag: '@phone' },
    async ({ page }) => {
      test.skip(!isPhone(page), 'phone only')
      await page.goto(`${DEV}/dev/components`)
      await page.waitForLoadState('networkidle')
      const burger = page.locator('.frame').first().locator('.burger')
      const menu = page.locator('dialog[open]')
      const opened = await recordMotion(page, async () => {
        await burger.click()
        await expect(menu).toBeVisible()
      })
      expect(timing(opened, 'fade-in')).toEqual([
        ['dialog.site-menu.open', 320, 0, SOFT],
        ['nav.links', 320, 160, OUT],
        ['a.language-switch.language', 320, 160, OUT],
      ])
      expect(timing(opened, 'fade-out')).toEqual([])
      await expect(menu.locator('.links a')).toHaveCount(4)
      await expect(menu.locator('.links a').first()).toBeFocused()
      await expect(menu.locator('a[aria-current="page"]')).toHaveCSS('color', 'rgb(229, 13, 20)')
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
      await expect(burger).toBeFocused()

      await burger.click()
      await expect(menu).toBeVisible()
      await settled(page)
      const closed = await recordMotion(page, async () => {
        await menu.locator('.close').click()
        await expect(menu).toHaveCount(0)
      })
      expect(timing(closed, 'fade-out')).toEqual([['dialog.site-menu.closing', 160, 0, 'linear']])
      await expect(burger).toBeFocused()
    },
  )

  test('with no text under it, the header fades out after 24px down past 80px and back after 16px up', async ({
    page,
  }) => {
    await page.goto(`${DEV}/dev/components`)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => {
      document
        .querySelector('.site-main')
        ?.insertAdjacentHTML('afterbegin', '<div style="height:1200px"></div>')
    })
    const header = page.locator(live)
    await scrollTo(page, 200)
    await expect(header).toHaveClass(/gone/)
    await expect(header).toHaveClass(/over/)
    await settled(page)
    await scrollTo(page, 184)
    await expect(header).toHaveClass(/gone/)
    const shown = await recordMotion(page, async () => {
      await scrollTo(page, 183)
      await expect(header).not.toHaveClass(/gone/)
    })
    expect(shown.map((m) => [m.target, m.property, m.duration, m.delay, m.easing])).toEqual([
      ['header.site-header.page.shown.over', 'opacity', 320, 0, OUT],
    ])
    await scrollTo(page, 207)
    await expect(header).not.toHaveClass(/gone/)
    const hidden = await recordMotion(page, async () => {
      await scrollTo(page, 208)
      await expect(header).toHaveClass(/gone/)
    })
    expect(hidden.map((m) => [m.target, m.property, m.duration, m.delay, m.easing])).toEqual([
      ['header.site-header.page.gone.over', 'opacity', 320, 0, SOFT],
    ])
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

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test(
    'T003-4 with reduce motion nothing animates and everything shows',
    { tag: '@phone' },
    async ({ page }) => {
      await page.goto(`${DEV}/dev/reveal`)
      await page.waitForLoadState('networkidle')
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
      for (const part of await page.locator('[data-reveal], [data-reveal] > *').all())
        await expect(part).toHaveCSS('opacity', '1')
      expect(
        await recordMotion(page, async () => {
          await page.locator('.site-main a.link').click()
          await expect(page).toHaveURL(/dev\/components/)
        }),
      ).toEqual([])
      await page.goto(`${DEV}/dev/components`)
      await page.waitForLoadState('networkidle')
      const header = page.locator(live)
      expect(
        await recordMotion(page, async () => {
          await scrollTo(page, 400)
          await expect(header).toHaveClass(/gone/)
        }),
      ).toEqual([])
      if (isPhone(page)) {
        await scrollTo(page, 0)
        await expect(header).not.toHaveClass(/gone/)
        const menu = page.locator('dialog[open]')
        expect(
          await recordMotion(page, async () => {
            await header.locator('.burger').click()
            await expect(menu).toBeVisible()
          }),
        ).toEqual([])
        expect(
          await recordMotion(page, async () => {
            await menu.locator('.close').click()
            await expect(menu).toHaveCount(0)
          }),
        ).toEqual([])
      }
    },
  )
})

test.describe('motion', () => {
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
          await settled(page)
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

  test('the favicon is the single A and is linked, with a manifest in each language', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
      'href',
      '/favicon.svg',
    )
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/site.webmanifest')
    await page.goto('/cn/')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      'href',
      '/site-cn.webmanifest',
    )
    for (const path of [
      '/favicon.svg',
      '/favicon.ico',
      '/apple-touch-icon.png',
      '/icon-192.png',
      '/icon-512.png',
      '/icon-maskable-512.png',
    ])
      expect((await page.request.get(path)).status(), path).toBe(200)
  })

  test('Chinese text never mixes fonts while the font files arrive at different times: on loading, on switching language and on moving on early', async ({
    page,
  }) => {
    let order = 0
    await page.route(/noto-.*\.woff2/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 250 * (order++ % 5)))
      await route.continue()
    })
    await page.addInitScript(() => {
      const seen: string[] = []
      ;(window as Window & { mixed?: string[] }).mixed = seen
      const look = () => {
        if (document.documentElement.classList.contains('cn-fonts')) {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent?.trim()
            if (!text || !node.parentElement || !/[\u3400-\u9fff]/.test(text)) continue
            const style = getComputedStyle(node.parentElement)
            const font = style.fontFamily.includes('Serif SC')
              ? '500 1em "Noto Serif SC"'
              : `${Number(style.fontWeight) >= 500 ? 500 : 400} 1em "Noto Sans SC"`
            if (!document.fonts.check(font, text)) seen.push(`${location.pathname}: ${text}`)
          }
        }
        requestAnimationFrame(look)
      }
      addEventListener('DOMContentLoaded', look)
    })
    const html = page.locator('html')
    const mixed = () => page.evaluate(() => (window as Window & { mixed?: string[] }).mixed)

    await page.goto('/cn/projects/bodu-new-vision')
    await expect(html).toHaveClass(/cn-fonts/, { timeout: 10_000 })
    await page.waitForTimeout(1500)
    expect(await mixed()).toEqual([])

    await page.goto('/news')
    await page.waitForLoadState('load')
    await page.locator('.site > .site-header .language-switch').click()
    await expect(page).toHaveURL(/\/cn\/news$/)
    await expect(html).toHaveClass(/cn-fonts/, { timeout: 10_000 })
    await page.waitForTimeout(1500)
    expect(await mixed()).toEqual([])

    await page.goto('/cn/contact')
    await expect(html).toHaveClass(/cn-fonts/, { timeout: 10_000 })
    await page.locator('.site > .site-header .nav a[href$="/cn/news"]').click()
    await expect(page).toHaveURL(/\/cn\/news$/)
    await expect(html).toHaveClass(/cn-fonts/, { timeout: 10_000 })
    await page.waitForTimeout(1500)
    expect(await mixed()).toEqual([])
  })

  test('a Chinese page that asks to save data loads only the fonts its own text needs', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
    })
    const requested = new Set<string>()
    page.on('request', (request) => {
      if (/noto-/.test(request.url())) requested.add(request.url())
    })
    await page.goto('/cn/contact')
    await expect(page.locator('html')).toHaveClass(/cn-fonts/, { timeout: 10_000 })
    await page.waitForTimeout(1500)
    const slices = await page.evaluate(
      () => [...document.fonts].filter((face) => face.family.includes('Noto')).length,
    )
    expect(requested.size).toBeGreaterThan(0)
    expect(requested.size).toBeLessThan(slices / 2)
  })

  test('a Chinese page loads its fonts from our own site within 1.5 MB, only after its first photos, and an English page loads no Chinese font', async ({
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
      const early = await page.evaluate(() => {
        const load = Math.min(
          ...(performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]).map(
            (entry) => entry.loadEventStart,
          ),
        )
        return performance
          .getEntriesByType('resource')
          .filter((entry) => /noto/.test(entry.name) && entry.startTime < load)
          .map((entry) => entry.name)
      })
      const sizes = await Promise.all(fonts.map((request) => request.sizes()))
      return {
        loaded,
        early,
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
    expect(chinese.early).toEqual([])
    expect(outside).toEqual([])
  })
})
