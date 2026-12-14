import { expect, test } from '@playwright/test'

test('T001-1 English is at / and Chinese at /cn/', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ATL Lighting Design')

  await page.goto('/cn/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('上海艾特照明设计')
})

test('the editor page loads', async ({ page }, testInfo) => {
  await page.route('**/__/firebase/init.json', (route) =>
    route.fulfill({ json: { projectId: 'e2e', apiKey: 'e2e' } }),
  )
  await page.goto('/admin')
  const phone = testInfo.project.name.endsWith('phone')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(phone ? '请用电脑打开' : '登录')
})
