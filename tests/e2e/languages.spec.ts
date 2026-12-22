import { expect, test } from '@playwright/test'

test('the editor page loads', async ({ page }, testInfo) => {
  await page.route('**/__/firebase/init.json', (route) =>
    route.fulfill({ json: { projectId: 'e2e', apiKey: 'e2e' } }),
  )
  await page.goto('/admin')
  const phone = testInfo.project.name.endsWith('phone')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(phone ? '请用电脑打开' : '登录')
})
