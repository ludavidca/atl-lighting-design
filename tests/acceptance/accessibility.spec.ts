import { readdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { settled } from '../e2e/support/motion'

const BUILT = '.output/public'
const PAGE_TYPES = ['/', '/projects', '/projects/bodu-new-vision', '/news', '/awards', '/contact']

const everyPage = () =>
  readdirSync(BUILT, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('index.html') && !file.startsWith('admin'))
    .map((file) => `/${file.replace(/index\.html$/, '')}`.replace(/(.)\/$/, '$1'))

const firstStory = () => everyPage().find((path) => path.startsWith('/news/')) ?? '/news'

const paths =
  process.env.ACCEPTANCE_EVERY_PAGE === '1'
    ? everyPage()
    : [...PAGE_TYPES, firstStory()].flatMap((path) => [path, path === '/' ? '/cn' : `/cn${path}`])

test.describe('T015-2 accessibility of the built site', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'same in every browser')

  for (const path of paths) {
    test(`no serious problems on ${path}`, { tag: '@phone' }, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      for (let y = 0; y < (await page.evaluate(() => document.body.scrollHeight)); y += 600) {
        await page.mouse.wheel(0, 600)
        await settled(page)
      }
      await settled(page)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([])
    })
  }
})
