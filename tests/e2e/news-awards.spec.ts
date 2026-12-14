import { readFileSync, readdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { overflowing } from './support/layout'
import { DEV } from './support/servers'

const folder = 'tests/fixtures/content/news'
const stories = readdirSync(folder).map(
  (name) =>
    JSON.parse(readFileSync(`${folder}/${name}`, 'utf8')) as { slug: string; hidden?: boolean },
)
const shown = stories.filter((story) => !story.hidden).map((story) => story.slug)
const hidden = stories.filter((story) => story.hidden).map((story) => story.slug)

for (const prefix of ['', '/cn']) {
  test(`T009-8 T009-2 every shown story opens from the list, and no hidden one exists (${prefix || '/'})`, async ({
    page,
  }) => {
    await page.goto(`${DEV}${prefix}/news`)
    const links = page.locator('.news-card')
    const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''))
    expect(hrefs.toSorted()).toEqual(shown.map((slug) => `${prefix}/news/${slug}`).toSorted())
    for (const href of hrefs) {
      const title = await page.locator(`.news-card[href="${href}"] h2`).innerText()
      await page.goto(DEV + href)
      await expect(page.locator('h1')).toHaveText(title)
      await page.goBack()
    }
    for (const slug of hidden) {
      const response = await page.goto(`${DEV}${prefix}/news/${slug}`)
      expect(response?.status()).toBe(404)
    }
  })
}

test('T009-3 a story with no photo shows a placeholder, and many photos sit in one viewer', async ({
  page,
}) => {
  await page.goto(`${DEV}/news`)
  await expect(
    page.locator('.news-card[href="/news/frankfurt-lighting-fair"] .placeholder'),
  ).toBeVisible()
  await page.goto(`${DEV}/news/frankfurt-lighting-fair`)
  await expect(page.locator('.viewer')).toHaveCount(0)
  await expect(page.locator('.story .body p')).toHaveCount(1)
  await page.goto(`${DEV}/news/hills-of-light`)
  await expect(page.locator('.viewer')).toHaveCount(1)
  await expect(page.locator('.viewer .count')).toHaveText('1 / 4')
})

test('T009-4 T009-5 T009-7 English lists only international awards with a project; Chinese lists all', async ({
  page,
}) => {
  await page.goto(`${DEV}/awards`)
  await expect(page.locator('.award-year .year')).toHaveText(['2023', '2022'])
  await expect(page.getByText('CIES', { exact: false })).toHaveCount(0)
  await expect(page.locator('.award-year .prize').filter({ hasText: 'Shortlisted' })).toHaveCount(1)
  for (const entry of await page.locator('.entry').all()) {
    await expect(entry).toHaveAttribute('href', /^\/projects\//)
    await expect(entry.locator('img')).toHaveCount(1)
  }

  await page.goto(`${DEV}/cn/awards`)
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
      await page.goto(DEV + path)
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
      const photo = page.locator('main img').first()
      await expect(photo).toBeVisible()
      expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
  })
})

test.describe('layout', () => {
  for (const width of [390, 768, 1440]) {
    test(`nothing scrolls sideways or is clipped at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ['/news', '/news/frankfurt-lighting-fair', '/awards']) {
        for (const prefix of ['', '/cn']) {
          await page.goto(DEV + prefix + path)
          expect(await overflowing(page), prefix + path).toEqual([])
        }
      }
    })
  }
})
