import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const DEV = 'http://localhost:3100'
const live = '.site > .site-header'
const isPhone = (page: Page) => page.viewportSize()!.width < 761

async function overflowing(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const found: string[] = []
    if (document.documentElement.scrollWidth > window.innerWidth)
      found.push('page scrolls sideways')
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('dialog:not([open]), .skip') || !el.offsetParent) continue
      const r = el.getBoundingClientRect()
      const clipped =
        el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible'
      if (r.width > 1 && (r.right > width + 1 || r.left < -1 || clipped))
        found.push(`${el.tagName.toLowerCase()}.${el.className}: ${el.textContent?.slice(0, 30)}`)
    }
    return found
  })
}

test.describe('language switch', () => {
  test('T003-1 keeps the page when switching to Chinese and back', async ({ page }) => {
    await page.goto(`${DEV}/dev/components?view=1`)
    const toChinese = page.locator('.site-header .language-switch').first()
    await expect(toChinese).toHaveAttribute('href', '/cn/dev/components?view=1')
    await expect(toChinese).toHaveAttribute('lang', 'zh-Hans')
    await page.goto(`${DEV}/cn/dev/components`)
    await expect(page.locator('.site-header .language-switch').first()).toHaveAttribute(
      'href',
      '/dev/components',
    )
  })

  test('T003-1 the switch on the built site lands on the same page in the other language', async ({
    page,
  }) => {
    await page.goto('/')
    if (isPhone(page)) {
      await page.locator(`${live} .burger`).click()
      await page.locator('dialog[open] .language-switch').click()
    } else await page.locator(`${live} .language-switch`).click()
    await expect(page).toHaveURL(/\/cn\/?$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
    if (isPhone(page)) {
      await page.locator(`${live} .burger`).click()
      await page.locator('dialog[open] .language-switch').click()
    } else await page.locator(`${live} .language-switch`).click()
    await expect(page).toHaveURL(/localhost:4173\/$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})

test.describe('layout', () => {
  for (const width of [390, 768, 1440]) {
    for (const path of ['/dev/components', '/cn/dev/components', '/dev/reveal', '/cn/dev/reveal']) {
      test(`T003-2 nothing scrolls sideways or is clipped at ${width} on ${path}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(DEV + path)
        expect(await overflowing(page)).toEqual([])
        const words = page.locator('.frame .nav a')
        for (const link of await words.all())
          if (await link.isVisible()) expect((await link.boundingBox())!.height).toBeLessThan(50)
      })
    }
  }

  for (const path of ['/', '/cn']) {
    test(`T003-2 the built page ${path} does not scroll sideways`, async ({ page }) => {
      await page.goto(path)
      expect(await overflowing(page)).toEqual([])
    })
  }

  test('the page column keeps one left edge, with the facts beside the text', async ({ page }) => {
    await page.goto(`${DEV}/dev/components`)
    const column = page.locator('.page-column.project')
    const left = async (selector: string) => (await column.locator(selector).boundingBox())!.x
    const edge = await left('.sample-title')
    expect(await left('.sample-photo')).toBeCloseTo(edge, 0)
    expect(await left('.info')).toBeCloseTo(edge, 0)
    expect(await left('.facts')).toBeCloseTo(edge, 0)
    const facts = (await column.locator('.facts').boundingBox())!
    const body = (await column.locator('.body').boundingBox())!
    if (isPhone(page)) {
      expect(await left('.body')).toBeCloseTo(edge, 0)
      expect(body.y).toBeGreaterThanOrEqual(facts.y + facts.height)
    } else {
      expect(body.x).toBeGreaterThan(facts.x + facts.width - 1)
      expect(Math.abs(body.y - facts.y)).toBeLessThan(2)
    }
  })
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

  test('on phones the logo shows only ATL and the words move to a menu', async ({ page }) => {
    test.skip(!isPhone(page), 'phone only')
    await page.goto(`${DEV}/dev/components`)
    expect((await page.locator(`${live} .logo img`).boundingBox())!.width).toBe(55)
    await expect(page.locator(`${live} .nav`)).toBeHidden()
    await expect(page.locator(`${live} .bar .language-switch`)).toBeHidden()
    await expect(page.locator(`${live} .burger`)).toBeVisible()
  })

  test('the phone menu opens, closes with Esc or its button, and gives focus back', async ({
    page,
  }) => {
    test.skip(!isPhone(page), 'phone only')
    await page.goto(`${DEV}/dev/components`)
    const burger = page.locator('.frame').first().locator('.burger')
    await burger.click()
    const menu = page.locator('dialog[open]')
    await expect(menu).toBeVisible()
    await expect(menu.locator('.links a')).toHaveCount(4)
    await expect(menu.locator('.links a').first()).toBeFocused()
    await expect(menu.locator('a[aria-current="page"]')).toHaveCSS('color', 'rgb(217, 18, 20)')
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(burger).toBeFocused()
    await burger.click()
    await page.locator('dialog[open] .close').click()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await expect(burger).toBeFocused()
  })

  test('the header leaves on the way down and comes back on the way up', async ({ page }) => {
    await page.goto(`${DEV}/dev/components`)
    const header = page.locator(live)
    const scrollBy = (y: number) => page.evaluate((by) => window.scrollBy(0, by), y)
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
    const slot = (await frame.locator('.slot-mark').boundingBox())!
    const language = (await frame.locator('.bar .language-switch').boundingBox())!
    const header = (await frame.locator('.site-header').boundingBox())!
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

  test('the reveal brings in the first screen only; a slow photo waits in low light', async ({
    page,
  }) => {
    await page.route('**/*.jpg', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.continue()
    })
    await page.goto(`${DEV}/dev/reveal`, { waitUntil: 'domcontentloaded' })
    const first = page.locator('[data-reveal] img').first()
    await expect(first).toHaveCSS('opacity', '0.22')
    const last = page.locator('[data-reveal]').last()
    await expect(last.locator('img')).toHaveCSS('opacity', '1')
    expect(await last.evaluate((el) => el.firstElementChild!.getAnimations().length)).toBe(0)
    await expect(first).toHaveCSS('opacity', '1', { timeout: 5000 })
  })

  test('T003-5 with JavaScript off the reveal leaves nothing hidden', async ({ browser }) => {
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
    test(`T003-6 no serious problems on ${path}`, async ({ page }) => {
      await page.goto(DEV + path)
      await page.waitForLoadState('networkidle')
      const scan = async () =>
        (await new AxeBuilder({ page }).exclude('nuxt-devtools-frame').analyze()).violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
      expect(await scan()).toEqual([])
      if (isPhone(page)) {
        await page.locator('.site > .site-header .burger').click()
        await expect(page.locator('dialog[open]')).toBeVisible()
        expect(await scan()).toEqual([])
      }
    })
  }
})

test.describe('built site', () => {
  test('the development pages are not in the built site', async ({ page }) => {
    for (const path of ['/dev/components', '/cn/dev/components', '/dev/reveal']) {
      const response = await page.request.get(path)
      expect(response.status(), path).toBe(404)
    }
  })

  test('the favicon is the single A and is linked', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
      'href',
      '/favicon.svg',
    )
    for (const path of ['/favicon.svg', '/favicon.ico'])
      expect((await page.request.get(path)).status(), path).toBe(200)
  })

  test('fonts come from our own site and Chinese uses the system fonts', async ({ page }) => {
    const outside: string[] = []
    page.on('request', (request) => {
      if (!request.url().startsWith('http://localhost:4173')) outside.push(request.url())
    })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.fonts.check('15px Commissioner'))).toBe(true)
    expect(outside).toEqual([])
    await page.goto('/cn')
    const family = await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily)
    expect(family).toMatch(/Songti SC/)
  })
})
