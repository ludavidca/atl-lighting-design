import { expect, test } from '@playwright/test'
import { LANGUAGE_TAGS } from '../../shared/schema/locales.ts'

test('T004-1 the English and Chinese home pages load', async ({ page }) => {
  for (const [path, lang] of [
    ['/', LANGUAGE_TAGS.en],
    ['/cn/', LANGUAGE_TAGS.cn],
  ] as const) {
    const response = await page.goto(path)
    expect(response?.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
  }
})

test('T004-2 pages revalidate, hashed files cache for a year, nothing is indexed', async ({
  request,
}) => {
  const page = await request.get('/cn/')
  const hashed = (await page.text()).match(/\/_nuxt\/[\w-]+\.js/)?.[0]
  expect(hashed).toBeDefined()
  const asset = await request.get(hashed ?? '')
  const payload = await request.get('/cn/_payload.json')

  for (const response of [page, payload]) {
    expect(response.headers()['cache-control']).toBe('public, max-age=0, must-revalidate')
  }
  expect(asset.headers()['cache-control']).toBe('public, max-age=31536000, immutable')
  for (const response of [page, payload, asset]) {
    expect(response.headers()['x-robots-tag']).toBe('noindex')
  }
})
