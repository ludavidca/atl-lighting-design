import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, type Page } from '@playwright/test'
import { DEFAULT_LOCALE, LOCALES } from '../shared/schema/locales.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:4173' },
    out: { type: 'string', default: 'test-results/screenshots' },
    path: { type: 'string', multiple: true, default: ['/'] },
    to: { type: 'string' },
    duration: { type: 'string', default: '800' },
  },
})

const widths = [390, 1440]
const localised = (locale: string, path: string) =>
  locale === DEFAULT_LOCALE ? path : `/${locale}${path}`
const slug = (path: string) => path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'

async function captureTransition(page: Page, to: string, name: string) {
  await page.evaluate((target) => {
    const root = document.querySelector('#__nuxt') as HTMLElement & {
      __vue_app__: { config: { globalProperties: { $router: { push: (to: string) => unknown } } } }
    }
    void root.__vue_app__.config.globalProperties.$router.push(target)
  }, to)
  const start = Date.now()
  while (Date.now() - start < Number(values.duration)) {
    const elapsed = String(Date.now() - start).padStart(4, '0')
    await page.screenshot({ path: `${name}-frame-${elapsed}ms.png` })
  }
}

mkdirSync(values.out, { recursive: true })
const browser = await chromium.launch()
for (const width of widths) {
  const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 900 } })
  for (const locale of LOCALES) {
    for (const path of values.path) {
      const name = join(values.out, `${slug(path)}-${locale}-${width}`)
      await page.goto(new URL(localised(locale, path), values.url).href, {
        waitUntil: 'networkidle',
      })
      await page.screenshot({ path: `${name}.png`, fullPage: true })
      if (values.to) await captureTransition(page, localised(locale, values.to), name)
    }
  }
  await page.close()
}
await browser.close()
console.log(`Screenshots saved in ${values.out}`)
