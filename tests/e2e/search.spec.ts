import { expect, test, type Page } from '@playwright/test'
import { DEV } from './support/servers'

async function openSearch(page: Page, path: string) {
  await page.goto(DEV + path)
  await page.waitForLoadState('networkidle')
  await page.locator('.search-button:visible').click()
  return page.getByRole('dialog')
}

test('T011-3 the index downloads only when search opens, and Escape gives focus back', async ({
  page,
}) => {
  const fetched: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/search/')) fetched.push(request.url())
  })
  await page.goto(`${DEV}/news`)
  await page.waitForLoadState('networkidle')
  expect(fetched).toEqual([])

  await page.locator('.search-button:visible').focus()
  await page.keyboard.press('Enter')
  const layer = page.getByRole('dialog')
  await expect(layer.getByRole('searchbox')).toBeFocused()
  await expect(layer.getByRole('link', { name: 'Hospitality' })).toBeVisible()
  expect(fetched).toEqual([`${DEV}/search/en.json`])

  await page.keyboard.press('Escape')
  await expect(layer).toBeHidden()
  await expect(page.locator('.search-button:visible')).toBeFocused()
})

test('T011-1 T011-2 results open the project, the filtered list or the story', async ({ page }) => {
  let layer = await openSearch(page, '/')
  await layer.getByRole('searchbox').fill('hosp')
  await expect(layer.locator('h2').first()).toHaveText('Category')
  await layer.getByRole('link', { name: /Hospitality.*See all 1 projects/ }).click()
  await expect(page).toHaveURL(`${DEV}/projects?category=hospitality`)
  await expect(layer).toBeHidden()

  layer = await openSearch(page, '/')
  await layer.getByRole('searchbox').fill('wuxi')
  await expect(layer.locator('.row b')).toHaveText([
    'Huishan Ancient Town, Phase I',
    'Fangxia Hotel',
  ])
  await layer.getByRole('searchbox').press('ArrowDown')
  await layer.getByRole('searchbox').press('ArrowDown')
  await layer.getByRole('searchbox').press('Enter')
  await expect(page).toHaveURL(`${DEV}/projects/fangxia-hotel`)
})

test('T011-1 T011-3 Chinese search, hidden projects and nothing found', async ({ page }) => {
  const layer = await openSearch(page, '/cn/news')
  const box = layer.getByRole('searchbox')
  await box.fill('放下')
  await expect(layer.locator('.row').first()).toHaveAttribute('href', '/cn/projects/fangxia-hotel')
  await box.fill('湖畔办公楼')
  await expect(layer.locator('.note')).toHaveText('没有找到与“湖畔办公楼”相关的内容。')
  await expect(layer.locator('.row')).toHaveCount(0)
  await box.fill('，。')
  await expect(layer.locator('.note')).toHaveCount(0)
  await expect(layer.getByRole('link', { name: '酒店餐饮' })).toBeVisible()
})

for (const [path, heading] of [
  ['/no-such-page', 'Page not found'],
  ['/cn/no-such-page', '找不到页面'],
]) {
  test(`T011-4 a missing page says so in its language (${path})`, async ({ page }) => {
    await page.route(DEV + path, (route) =>
      route.fulfill({ status: 404, path: 'node_modules/.cache/dev-site/public/404.html' }),
    )
    await page.goto(DEV + path)
    await expect(page.locator('h1')).toHaveText(heading)
    await expect(page).toHaveTitle(new RegExp(`^${heading} · `))
  })
}
