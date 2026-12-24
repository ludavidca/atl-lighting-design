import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { QueryTable } from '../../functions/src/redirects/find.ts'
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

test('T011-4 every sitemap address opens without a redirect and names itself as canonical', async ({
  request,
}) => {
  const xml = await (await request.get('/sitemap.xml')).text()
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname)
  expect(paths).toContain('/cn/projects')
  for (const path of paths) {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status(), path).toBe(200)
    const canonical = /<link[^>]*rel="canonical"[^>]*>/.exec(await response.text())?.[0]
    expect(new URL(/href="([^"]+)"/.exec(canonical ?? '')?.[1] ?? '').pathname).toBe(path)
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

test('T011-5 old addresses move permanently to working pages; unknown ones are not found', async ({
  request,
}) => {
  const { hosting } = JSON.parse(readFileSync('firebase.json', 'utf8')) as {
    hosting: { redirects?: { source: string; destination: string }[] }
  }
  for (const { source, destination } of hosting.redirects ?? []) {
    const old = await request.get(source.replace('{,/}', ''), { maxRedirects: 0 })
    expect(old.status()).toBe(301)
    expect(new URL(old.headers().location, 'https://site').pathname).toBe(
      new URL(destination, 'https://site').pathname,
    )
    expect((await request.get(destination)).status()).toBe(200)
  }
  expect((await request.get('/no-such-old-page.php')).status()).toBe(404)
})

test('T011-5 old addresses with a query string reach their pages through the function', async ({
  request,
}) => {
  const table = JSON.parse(readFileSync('functions/src/redirects/table.json', 'utf8')) as QueryTable
  for (const [path, { param, pages }] of Object.entries(table)) {
    const [value, to] = Object.entries(pages)[0]
    const address = `${path}?${param}=${value}&from=singlemessage`
    const old = await request.get(address, { maxRedirects: 0 })
    expect(old.status(), address).toBe(301)
    expect(old.headers().location).toBe(to)
    expect((await request.get(to, { maxRedirects: 0 })).status(), to).toBe(200)
  }
  expect((await request.get('/case-info.php?id=9999')).status()).toBe(404)
})
