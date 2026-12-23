import { expect, test } from '@playwright/test'
import { box, overflowing } from './support/layout'
import { DEV } from './support/servers'

const PAGES = [
  '/',
  '/contact',
  '/projects',
  '/projects/usnisa-palace-zen-scenery',
  '/news',
  '/news/frankfurt-lighting-fair',
  '/awards',
  '/dev/components',
]

const PATHS = PAGES.flatMap((path) => [path, `/cn${path === '/' ? '' : path}`])

for (const width of [390, 768, 1440]) {
  test.describe(`T003-2 T008-7 T010-5 at ${width}`, () => {
    for (const path of PATHS) {
      test(`${path} does not scroll sideways or clip a title`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(DEV + path)
        await page.evaluate(() => document.fonts.ready)
        expect(await overflowing(page)).toEqual([])
        const clipped = await page
          .locator('h1, .name')
          .evaluateAll((titles) =>
            titles.some((title) => title.scrollWidth > title.clientWidth + 1),
          )
        expect(clipped).toBe(false)
        for (const link of await page.locator('.frame .nav a').all())
          if (await link.isVisible()) expect((await box(link)).height).toBeLessThan(50)
      })
    }
  })
}

test('an unknown Chinese address shows the Chinese 404 page, with English beside it and a way home', async ({
  page,
}) => {
  await page.route('**/cn/no-such-page', async (route) =>
    route.fulfill({ status: 404, path: 'node_modules/.cache/dev-site/public/404.html' }),
  )
  await page.goto(`${DEV}/cn/no-such-page`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('找不到页面')
  await expect(page.getByText('Page not found')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await expect(page).toHaveTitle('找不到页面 · 上海艾特照明设计')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
  await expect(page.locator('.site-header .language')).toHaveAttribute('href', '/')
  await expect(page.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/')
})
