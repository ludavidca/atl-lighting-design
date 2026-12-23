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

test('an unknown address shows the site’s own page with a way home in both languages', async ({
  page,
}) => {
  await page.goto(`${DEV}/404.html`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
  await expect(page.getByText('找不到这个页面')).toBeVisible()
  await expect(page.locator('.site-header')).toBeVisible()
  await expect(page.getByRole('link', { name: '返回首页' })).toHaveAttribute('href', '/cn')
})
