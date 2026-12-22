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

for (const width of [390, 768, 1440]) {
  test(`T003-2 T008-7 T010-5 no page scrolls sideways or clips a title at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const path of PAGES.flatMap((path) => [path, `/cn${path === '/' ? '' : path}`])) {
      await page.goto(DEV + path, { waitUntil: 'networkidle' })
      expect(await overflowing(page), path).toEqual([])
      const clipped = await page
        .locator('h1, .name')
        .evaluateAll((titles) => titles.some((title) => title.scrollWidth > title.clientWidth + 1))
      expect(clipped, path).toBe(false)
      for (const link of await page.locator('.frame .nav a').all())
        if (await link.isVisible()) expect((await box(link)).height, path).toBeLessThan(50)
    }
  })
}
