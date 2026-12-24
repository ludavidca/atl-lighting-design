import { readdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { settled } from '../e2e/support/motion'

type Node = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number]['nodes'][number]

const BUILT = '.output/public'
const LOGO_RED = { fgColor: '#e50d14', bgColor: '#0b0b0d' }
const LOGO_RED_TEXT = [
  '.site-header .nav a.on',
  'dialog .links a.on',
  '.category-filter a.on',
  '.category-filter .toggle',
  '.error-page .words a',
].join(', ')
const PAGE_TYPES = ['/', '/projects', '/projects/bodu-new-vision', '/news', '/awards', '/contact']

const everyPage = () =>
  readdirSync(BUILT, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('index.html') && !file.startsWith('admin'))
    .map((file) => `/${file.replace(/index\.html$/, '')}`.replace(/(.)\/$/, '$1'))
    .concat('/404.html')

const firstStory = () => everyPage().find((path) => path.startsWith('/news/')) ?? '/news'

const paths =
  process.env.ACCEPTANCE_EVERY_PAGE === '1'
    ? everyPage()
    : [...PAGE_TYPES, firstStory()]
        .flatMap((path) => [path, path === '/' ? '/cn' : `/cn${path}`])
        .concat('/404.html')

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
      await page.evaluate((selector) => {
        for (const el of document.querySelectorAll(selector)) el.setAttribute('data-logo-red', '')
      }, LOGO_RED_TEXT)
      const { violations } = await new AxeBuilder({ page }).analyze()
      const logoRed = (id: string, node: Node) =>
        id === 'color-contrast' &&
        node.html.includes('data-logo-red') &&
        node.any.some(
          ({ data }) =>
            (data as typeof LOGO_RED | null)?.fgColor === LOGO_RED.fgColor &&
            (data as typeof LOGO_RED).bgColor === LOGO_RED.bgColor,
        )
      expect(
        violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => ({ ...v, nodes: v.nodes.filter((node) => !logoRed(v.id, node)) }))
          .filter((v) => v.nodes.length > 0)
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([])
    })
  }
})
