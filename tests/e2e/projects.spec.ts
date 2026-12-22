import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { findEditorFields } from '../../scripts/lib/output-checks'
import { recordTransition } from './support/transitions'
import { DEV } from './support/servers'

const VISIBLE = [
  'bodu-east-lane',
  'huishan-ancient-town',
  'jiangning-citizen-center',
  'fangxia-hotel',
  'taibai-valley',
  'yuan-jia-village',
  'usnisa-palace-zen-scenery',
  'han-culture-museum',
]
const tiles = (page: Page) => page.locator('.grid > a')
const filter = (page: Page) => page.locator('.category-filter')
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 760

async function chooseCategory(page: Page, name: string) {
  if (await filter(page).locator('.toggle').isVisible()) {
    await filter(page).locator('.toggle').click()
    await filter(page).locator('.sheet').getByRole('link', { name, exact: true }).click()
  } else {
    await filter(page).locator('.row').getByRole('link', { name, exact: true }).click()
  }
}

async function switchLanguage(page: Page) {
  if (isPhone(page)) {
    await page.locator('.site-header .burger').click()
    await page.locator('dialog[open] .language-switch').click()
  } else {
    await page.locator('.site-header .language-switch').click()
  }
}

const slugsOnGrid = async (page: Page) =>
  (
    await tiles(page).evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
  ).map((href) => href.split('/').pop())

test.describe('projects', () => {
  test('T008-1 every visible project opens from the grid, in both languages', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    for (const prefix of ['', '/cn']) {
      await page.goto(`${DEV}${prefix}/projects`)
      expect(await slugsOnGrid(page)).toEqual(VISIBLE)
      for (const slug of VISIBLE) {
        const response = await page.request.get(`${DEV}${prefix}/projects/${slug}`)
        expect(response.status(), slug).toBe(200)
      }
    }
    await tiles(page).nth(3).click()
    await expect(page).toHaveURL(/\/cn\/projects\/fangxia-hotel$/)
    await expect(page.locator('h1')).toHaveText('放下酒店')
  })

  test('T008-2 T008-6 each filter shows its projects; empty categories are left out', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects`)
    await page.waitForLoadState('networkidle')
    const names = await filter(page).locator('.row a').allTextContents()
    expect(names.map((name) => name.trim())).toEqual([
      'All',
      'Arts & Culture',
      'City & Landscape',
      'Hospitality',
    ])
    for (const [name, count] of [
      ['City & Landscape', 5],
      ['Hospitality', 1],
      ['Arts & Culture', 2],
      ['All', 8],
    ] as const) {
      await chooseCategory(page, name)
      await expect(tiles(page)).toHaveCount(count)
    }
  })

  test('T008-2 previous and next follow list order and wrap', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects/bodu-east-lane`)
    const pager = page.locator('.pager a')
    await expect(pager.nth(0)).toHaveAttribute('href', '/projects/han-culture-museum')
    await expect(pager.nth(1)).toHaveAttribute('href', '/projects/huishan-ancient-town')
  })

  test('T008-3 a hidden project is in no list and its address gives 404', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects`)
    expect(await slugsOnGrid(page)).not.toContain('lakeside-office')
    expect((await page.request.get(`${DEV}/projects/lakeside-office`)).status()).toBe(404)
    await page.goto(`${DEV}/projects/taibai-valley`)
    await expect(page.locator(`a[href$="/lakeside-office"]`)).toHaveCount(0)
  })

  test('T008-4 Back from a project returns to the same category and place', async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 1440, height: 420 })
    await page.goto(`${DEV}/projects`)
    await page.waitForLoadState('networkidle')
    await chooseCategory(page, 'City & Landscape')
    await expect(page).toHaveURL(/category=city-and-landscape/)
    const place = 150
    await page.evaluate((top) => {
      window.scrollTo({ top, behavior: 'instant' })
    }, place)
    await tiles(page).last().dispatchEvent('click')
    await expect(page).toHaveURL(/\/projects\/yuan-jia-village$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/projects\?category=city-and-landscape$/)
    await expect(tiles(page)).toHaveCount(5)
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(place)
  })

  test('Back to Awards returns once, to the place on Awards', async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 1440, height: 420 })
    await page.goto(`${DEV}/`)
    await page.goto(`${DEV}/awards`)
    await page.waitForLoadState('networkidle')
    const award = page.locator('.awards-page a[href$="/projects/fangxia-hotel"]').last()
    await award.scrollIntoViewIfNeeded()
    const place = await page.evaluate(() => Math.round(window.scrollY))
    expect(place).toBeGreaterThan(0)
    await award.click()
    await expect(page).toHaveURL(/\/projects\/fangxia-hotel$/)
    await page.locator('.project-page .back').dblclick()
    await expect(page).toHaveURL(/\/awards$/)
    await expect
      .poll(() => page.evaluate(() => Math.round(window.scrollY)))
      .toBeGreaterThan(place - 4)
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBeLessThan(place + 4)
    await expect(page).toHaveURL(/\/awards$/)
  })

  test(
    'T008-5 the category survives the menu and a language switch',
    { tag: '@phone' },
    async ({ page }) => {
      await page.goto(`${DEV}/projects`)
      await page.waitForLoadState('networkidle')
      await chooseCategory(page, 'Arts & Culture')
      await expect(tiles(page)).toHaveCount(2)
      await tiles(page).first().click()
      await expect(page.locator('h1')).toContainText('Usnisa Palace')
      if (isPhone(page)) {
        await page.locator('.site-header .burger').click()
        await page.locator('dialog[open]').getByRole('link', { name: 'Projects' }).click()
      } else {
        await page.locator('.site-header nav').getByRole('link', { name: 'Projects' }).click()
      }
      await expect(page).toHaveURL(/\/projects\?category=arts-and-culture$/)
      await expect(tiles(page)).toHaveCount(2)

      await switchLanguage(page)
      await expect(page).toHaveURL(/\/cn\/projects\?category=arts-and-culture$/)
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
      await expect(tiles(page)).toHaveCount(2)
      await expect(filter(page).locator('[aria-current]').first()).toHaveText('文化艺术')
      await switchLanguage(page)
      await expect(page).toHaveURL(/\/projects\?category=arts-and-culture$/)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    },
  )

  test('T008-7 a project with no year, no text and one photo has no gaps or empty labels', async ({
    page,
  }) => {
    await page.goto(`${DEV}/projects/han-culture-museum`)
    const facts = page.locator('.facts dt')
    await expect(facts).toHaveText(['Location', 'Category'])
    await expect(page.locator('.body p')).toHaveCount(0)
    await expect(page.locator('.viewer .count')).toHaveCount(0)
    await page.goto(`${DEV}/projects`)
    await expect(tiles(page).last().locator('.place')).toHaveText('Hanzhong, China')
  })

  test(
    'the category switch dissolves without a flash',
    { tag: '@phone' },
    async ({ page }, testInfo) => {
      await page.goto(`${DEV}/projects`)
      await page.waitForLoadState('networkidle')
      if (isPhone(page)) await filter(page).locator('.toggle').click()
      const link = filter(page)
        .locator(isPhone(page) ? '.sheet' : '.row')
        .getByRole('link', { name: 'Hospitality', exact: true })
      const problems = await recordTransition(
        page,
        () => link.click(),
        { expectedMs: 320, still: { header: '.site > .site-header .logo' } },
        testInfo,
      )
      await expect(tiles(page)).toHaveCount(1)
      expect(problems).toEqual([])
    },
  )
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test.skip(({ browserName }) => browserName !== 'chromium', 'same in every browser')

  test('T008-8 titles, text and photos are in the built pages', async ({ page }) => {
    await page.goto(`${DEV}/cn/projects`)
    await expect(tiles(page)).toHaveCount(VISIBLE.length)
    await expect
      .poll(async () => (await tiles(page).first().textContent())?.replaceAll('\u2060', ''))
      .toContain('亳都东巷老街')
    await expect(tiles(page).first().locator('img')).toHaveAttribute('srcset', /\.webp/)
    await page.goto(`${DEV}/projects/fangxia-hotel`)
    await expect(page.locator('h1')).toHaveText('Fangxia Hotel')
    await expect(page.locator('.body')).toContainText('letting go of mundane desires')
    await expect(page.locator('.viewer img').first()).toHaveAttribute('srcset', /\.webp/)
  })
})

test('T008-9 the built site carries no editor-only fields', ({ page }) => {
  test.skip(page.context().browser()?.browserType().name() !== 'chromium' || isPhone(page))
  const root = 'node_modules/.cache/dev-site/public'
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.(html|json)$/.test(path) && statSync(join(root, path)).isFile())
    .map((path) => ({ path, size: 0, text: readFileSync(join(root, path), 'utf8') }))
  expect(files.some((file) => file.path.endsWith('_payload.json'))).toBe(true)
  expect(findEditorFields(files, new Set())).toEqual([])
})
