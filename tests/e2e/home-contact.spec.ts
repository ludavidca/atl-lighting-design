import { expect, test, type Page } from '@playwright/test'
import { DEV } from './support/servers'
import { viewportWidth } from './support/layout'

const PAGES = ['/', '/contact', '/cn', '/cn/contact']

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
}

test('T010-3 each office links its address to the right map app, phone and email', async ({
  page,
}) => {
  for (const path of ['/contact', '/cn/contact']) {
    await page.goto(`${DEV}${path}`)
    const offices = page.locator('.office')
    await expect(offices).toHaveCount(3)
    const maps = await offices
      .locator('a.address')
      .evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).host))
    expect(maps).toEqual(['uri.amap.com', 'uri.amap.com', 'www.google.com'])
    await expect(offices.first().locator('a[href="tel:+862152137649"]')).toBeVisible()
    await expect(offices.first().locator('a[href="mailto:info@atl-design.com"]')).toBeVisible()
    await expect(page.locator('.careers a[href="mailto:hr@atl-design.com"]')).toBeVisible()
    await expect(page.locator('.careers a[href="tel:+862152137649"]')).toBeVisible()
  }
})

test('T010-4 an office without a photo keeps its name in line with the others', async ({
  page,
}) => {
  test.skip(viewportWidth(page) <= 760, 'one column on phones')
  await page.goto(`${DEV}/contact`)
  const tops = await page
    .locator('.office h2')
    .evaluateAll((names) => names.map((name) => Math.round(name.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
})

test('T010-5 no sideways scroll at phone, tablet and desktop widths', async ({ page }) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of PAGES) {
      await page.goto(`${DEV}${path}`, { waitUntil: 'networkidle' })
      await noSidewaysScroll(page)
    }
  }
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('Home and Contact show their text and photos', async ({ page }) => {
    await page.goto(`${DEV}/`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Our Company')
    await expect(page.getByText('Richard Wang', { exact: true })).toBeVisible()
    await expect(page.locator('.slide img').first()).toHaveJSProperty('complete', true)

    await page.goto(`${DEV}/cn/contact`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('联系我们')
    await expect(page.locator('.office').first()).toContainText('上海市黄浦区保屯路333弄18号')
  })
})

test('About scrolls to where the photo ends, and the footer shows this year', async ({ page }) => {
  await page.goto(`${DEV}/`)
  await page.locator('.slideshow .down').click()
  const bottom = await page
    .locator('.slideshow')
    .evaluate((stage) => Math.round(stage.getBoundingClientRect().height))
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(bottom)
  await expect(page.locator('.site-footer')).toContainText(String(new Date().getFullYear()))
})

test('each slide with a project links to it, in both languages', async ({ page }) => {
  for (const [path, href] of [
    ['/', '/projects/fangxia-hotel'],
    ['/cn', '/cn/projects/fangxia-hotel'],
  ] as const) {
    await page.goto(`${DEV}${path}`)
    await expect(page.locator('.slideshow .caption')).toHaveAttribute('href', href)
  }
})

test('only the first slide and the first office photo load first', async ({ page }) => {
  await page.goto(`${DEV}/`)
  await expect(page.locator('.home img[fetchpriority="high"]')).toHaveCount(1)
  await page.goto(`${DEV}/contact`)
  await expect(page.locator('.contact img[fetchpriority="high"]')).toHaveCount(1)
  await expect(page.locator('.office').first().locator('img')).toHaveAttribute(
    'fetchpriority',
    'high',
  )
})
