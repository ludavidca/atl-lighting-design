import { readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { box, overflowing } from './support/layout'
import { DEV } from './support/servers'

const folder = 'tests/fixtures/content/news'
const stories = readdirSync(folder).map(
  (name) =>
    JSON.parse(readFileSync(`${folder}/${name}`, 'utf8')) as { slug: string; hidden?: boolean },
)
const shown = stories.filter((story) => !story.hidden).map((story) => story.slug)
const hidden = stories.filter((story) => story.hidden).map((story) => story.slug)

async function open(page: Page, path: string) {
  const response = await page.goto(DEV + path)
  await page.waitForLoadState('networkidle')
  return response
}

for (const prefix of ['', '/cn']) {
  test(`T009-8 T009-2 every shown story opens from the list, and no hidden one exists (${prefix || '/'})`, async ({
    page,
  }) => {
    await open(page, `${prefix}/news`)
    const links = page.locator('.news-card')
    const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''))
    expect(hrefs.toSorted()).toEqual(shown.map((slug) => `${prefix}/news/${slug}`).toSorted())
    const titles = await page.locator('.news-card h2').allInnerTexts()
    for (const [index, href] of hrefs.entries()) {
      await open(page, href)
      await expect(page.locator('h1')).toHaveText(titles[index] ?? '')
    }
    for (const slug of hidden) {
      const response = await page.request.get(`${DEV}${prefix}/news/${slug}`)
      expect(response.status()).toBe(404)
    }
  })
}

test('T009-3 a story with no photo shows a placeholder, and many photos sit in one viewer', async ({
  page,
}) => {
  await open(page, '/news')
  await expect(
    page.locator('.news-card[href="/news/frankfurt-lighting-fair"] .placeholder'),
  ).toBeVisible()
  await open(page, `/news/frankfurt-lighting-fair`)
  await expect(page.locator('.viewer')).toHaveCount(0)
  await expect(page.locator('.story .body p')).toHaveCount(1)
  await open(page, `/news/hills-of-light`)
  await expect(page.locator('.viewer')).toHaveCount(1)
  await expect(page.locator('.viewer .count')).toHaveText('1 / 4')
})

test('T009-4 T009-5 T009-7 English lists only international awards with a project; Chinese lists all', async ({
  page,
}) => {
  await open(page, `/awards`)
  await expect(page.locator('.award-year .year')).toHaveText(['2023', '2022'])
  await expect(page.getByText('CIES', { exact: false })).toHaveCount(0)
  await expect(page.locator('.award-year .prize').filter({ hasText: 'Shortlisted' })).toHaveCount(1)
  for (const entry of await page.locator('.entry').all()) {
    await expect(entry).toHaveAttribute('href', /^\/projects\//)
    await expect(entry.locator('img')).toHaveCount(1)
  }

  await open(page, `/cn/awards`)
  await expect(page.locator('.award-year .year')).toHaveText(['2023', '2022', '2014'])
  const plain = page.locator('.award-year div.entry')
  await expect(plain).toHaveText(/中照照明奖/)
  await expect(plain.locator('img')).toHaveCount(0)
  await expect(page.locator('.award-year .prize').filter({ hasText: '入围' })).toHaveCount(1)
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the news list, a story and the awards are readable', async ({ page }) => {
    for (const [path, heading] of [
      ['/news', 'Three projects receive 2026 IES Awards of Merit'],
      ['/news/hills-of-light', 'Our First Light Art Work: Hills of Light'],
      ['/cn/awards', '放下酒店'],
    ] as const) {
      await open(page, path)
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
      const photo = page.locator('main img').first()
      await expect(photo).toBeVisible()
      expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
  })
})

test('before scripts run, the Awards title, each year and its entries start in low light', async ({
  page,
}) => {
  await page.route('**/_nuxt/*.js', (route) => route.abort())
  for (const prefix of ['', '/cn']) {
    await page.goto(`${DEV}${prefix}/awards`)
    const opacities = await page.evaluate(() =>
      ['h1', '.award-year .year', '.award-year .entry > .words'].map((selector) =>
        Number(getComputedStyle(document.querySelector(selector) ?? document.body).opacity),
      ),
    )
    for (const opacity of opacities) expect(opacity, prefix).toBeLessThan(0.5)
  }
})

test.describe('layout', () => {
  for (const width of [390, 768, 1440]) {
    test(`nothing scrolls sideways or is clipped at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ['/news', '/news/frankfurt-lighting-fair', '/awards']) {
        for (const prefix of ['', '/cn']) {
          await open(page, prefix + path)
          expect(await overflowing(page), prefix + path).toEqual([])
        }
      }
    })

    test(`a year link lands on that year, clear of the header, at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 400 })
      await open(page, '/cn/awards#y2022')
      const header = await box(page.locator('.site-header'))
      const year = await box(page.locator('#y2022 .year'))
      expect(year.y).toBeGreaterThanOrEqual(header.y + header.height)
      expect(year.y).toBeLessThan(header.y + header.height + 40)
    })

    test(`the article's back link and title start below the header at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      for (const prefix of ['', '/cn']) {
        await open(page, `${prefix}/news/hills-of-light`)
        const header = await box(page.locator('.site-header'))
        for (const part of [page.locator('.story .back i'), page.locator('.story h1')]) {
          expect((await box(part)).y, prefix).toBeGreaterThanOrEqual(header.y + header.height)
        }
      }
    })
  }
})
