import { readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { box } from './support/layout'
import {
  OUT,
  SOFT,
  motions,
  recordMotion,
  settled,
  watchMotionFromLoad,
  type Motion,
} from './support/motion'
import { DEV } from './support/servers'

const folder = 'tests/fixtures/content/news'
const stories = readdirSync(folder).map(
  (name) =>
    JSON.parse(readFileSync(`${folder}/${name}`, 'utf8')) as { slug: string; hidden?: boolean },
)
const shown = stories.filter((story) => !story.hidden).map((story) => story.slug)
const hidden = stories.filter((story) => story.hidden).map((story) => story.slug)

const chinese = (text: string) => new RegExp(Array.from(text).join('\u2060?'))

async function open(page: Page, path: string) {
  const response = await page.goto(DEV + path)
  await page.waitForLoadState('networkidle')
  return response
}

for (const prefix of ['', '/cn']) {
  test(`T009-8 T009-2 every shown story opens from the list, and no hidden one exists (${prefix || '/'})`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await open(page, `${prefix}/news`)
    const links = page.locator('.news-card')
    const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''))
    expect(hrefs.toSorted()).toEqual(shown.map((slug) => `${prefix}/news/${slug}`).toSorted())
    const titles = await page.locator('.news-card h2').allInnerTexts()
    for (const [index, href] of hrefs.entries()) {
      await open(page, href)
      await expect(page.locator('h1')).toHaveText(titles[index] ?? '')
    }
    for (const slug of hidden) {
      const response = await page.request.get(`${DEV}${prefix}/news/${slug}`)
      expect(response.status()).toBe(404)
    }
  })
}

test('T009-3 a story with no photo shows the office reception, and many photos sit in one viewer', async ({
  page,
}) => {
  await open(page, '/news')
  const card = page.locator('.news-card[href="/news/frankfurt-lighting-fair"]')
  await expect(card.locator('img')).toBeVisible()
  await expect(card.locator('.placeholder')).toHaveCount(0)
  await open(page, `/news/frankfurt-lighting-fair`)
  await expect(page.locator('.viewer img')).toBeVisible()
  await expect(page.locator('.story .body p')).toHaveCount(1)
  await open(page, `/news/hills-of-light`)
  await expect(page.locator('.viewer')).toHaveCount(1)
  await expect(page.locator('.viewer .count')).toHaveText('1 / 4')
})

test('T009-4 T009-5 T009-7 English lists only international awards with a project; Chinese lists all', async ({
  page,
}) => {
  await open(page, `/awards`)
  await expect(page.locator('.award-year .year')).toHaveText(['2023', '2022'])
  await expect(page.getByText('CIES', { exact: false })).toHaveCount(0)
  await expect(page.locator('.award-year .prize').filter({ hasText: 'Shortlisted' })).toHaveCount(1)
  for (const entry of await page.locator('.entry').all()) {
    await expect(entry).toHaveAttribute('href', /^\/projects\//)
    await expect(entry.locator('img')).toHaveCount(1)
  }

  await open(page, `/cn/awards`)
  await expect(page.locator('.award-year .year')).toHaveText(['2023', '2022', '2014'])
  const plain = page.locator('.award-year div.entry')
  await expect(plain).toHaveText(chinese('中照照明奖'))
  await expect(plain.locator('img')).toHaveCount(0)
  await expect(page.locator('.award-year .prize').filter({ hasText: chinese('入围') })).toHaveCount(
    1,
  )
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test.skip(({ browserName }) => browserName !== 'chromium', 'same in every browser')

  test('the news list, a story and the awards are readable', async ({ page }) => {
    for (const [path, heading] of [
      ['/news', 'Three projects receive 2026 IES Awards of Merit'],
      ['/news/hills-of-light', 'Our First Light Art Work: Hills of Light'],
      ['/cn/awards', chinese('放下酒店')],
    ] as const) {
      await open(page, path)
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
      const photo = page.locator('main img').first()
      await expect(photo).toBeVisible()
      expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
  })
})

test('before scripts run, Awards units start at .2 and photos at .22; the years stay lit', async ({
  page,
}) => {
  await page.route('**/_nuxt/*.js', (route) => route.abort())
  for (const prefix of ['', '/cn']) {
    await page.goto(`${DEV}${prefix}/awards`)
    const light = await page.evaluate(() =>
      ['h1', '.award-year .year', '.award-year .entry > .words', '.award-year .entry > .photo'].map(
        (selector) =>
          Number(getComputedStyle(document.querySelector(selector) ?? document.body).opacity),
      ),
    )
    expect(light, prefix).toEqual([0.2, 1, 0.2, 0.22])
  }
})

const timing = ({ target, duration, delay, easing }: Motion) => ({
  target,
  duration,
  delay,
  easing,
})
const byText = (a: object, b: object) => JSON.stringify(a).localeCompare(JSON.stringify(b))

const firstScreenArrival = (page: Page) =>
  page.evaluate(
    ([out, soft]) =>
      [...document.querySelectorAll<HTMLElement>('[data-reveal]')]
        .filter((unit) => {
          const r = unit.getBoundingClientRect()
          return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight
        })
        .flatMap((unit, i) => {
          const delay = Math.min(i, 3) * 80 + 80
          const parts = unit.dataset.reveal === 'self' ? [unit] : [...unit.children]
          return parts.map((part) => {
            const classes = [...part.classList].map((c) => `.${c}`).join('')
            const target = `${part.tagName.toLowerCase()}${classes}`
            if (part.matches('img, [data-reveal-photo]')) {
              return { target, duration: 960, delay, easing: soft }
            }
            return { target, duration: 640, delay: part === unit ? delay : delay + 80, easing: out }
          })
        }),
    [OUT, SOFT],
  )

async function arrive(page: Page, path: string) {
  await page.goto(DEV + path)
  await expect(page.locator('[data-revealed]')).toHaveCount(1)
  await settled(page)
  return motions(page)
}

test(
  'News and Awards: the first screen arrives in steps on entry, and nothing moves on scrolling down',
  { tag: '@phone' },
  async ({ page }) => {
    await watchMotionFromLoad(page)
    for (const path of ['/news', '/awards']) {
      const arrival = (await arrive(page, path)).filter(
        (m) => m.property === 'opacity' && m.target !== 'div.site',
      )
      expect(arrival.map(timing).toSorted(byText), path).toEqual(
        (await firstScreenArrival(page)).toSorted(byText),
      )
      const starts = arrival.map((m) => m.start)
      expect(Math.max(...starts) - Math.min(...starts), path).toBeLessThanOrEqual(40)
      const scrolled = await recordMotion(page, async () => {
        await page.evaluate(() => {
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
        })
        await page.waitForFunction(
          () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1,
        )
      })
      expect(
        scrolled.filter(
          (m) =>
            !m.target.startsWith('header.site-header') &&
            !(m.target.startsWith('h2.year') && m.property === 'top'),
        ),
        path,
      ).toEqual([])
    }
  },
)

const photoMotion = (list: Motion[]) =>
  list
    .filter((m) => m.target === 'img')
    .map(({ property, to, duration, delay, easing }) => ({ property, to, duration, delay, easing }))
    .toSorted((a, b) => a.property.localeCompare(b.property))

test('hovering a News or Awards photo lifts it softly, framed on News, and it settles back', async ({
  page,
}) => {
  const soft = { duration: 1400, delay: 0, easing: SOFT }
  await watchMotionFromLoad(page)
  for (const [path, lift, framed] of [
    ['/news', 'framed', true],
    ['/awards', 'photo', false],
  ] as const) {
    await arrive(page, path)
    const holder = page.locator(`[data-lift="${lift}"]`).first()
    const photo = holder.locator('img')
    const lifted = await recordMotion(page, async () => {
      await holder.hover()
      await expect(photo).toHaveCSS('transform', 'matrix(1.03, 0, 0, 1.03, 0, 0)')
    })
    expect(photoMotion(lifted), path).toEqual([
      ...(framed ? [{ property: 'clip-path', to: 'inset(1.456%)', ...soft }] : []),
      { property: 'filter', to: 'brightness(1.08)', ...soft },
      { property: 'transform', to: 'scale(1.03)', ...soft },
    ])
    const fell = await recordMotion(page, async () => {
      await page.mouse.move(0, 0)
      await expect(photo).toHaveCSS('transform', 'none')
    })
    expect(photoMotion(fell), path).toEqual([
      ...(framed ? [{ property: 'clip-path', to: 'inset(0px)', ...soft }] : []),
      { property: 'filter', to: 'none', ...soft },
      { property: 'transform', to: 'none', ...soft },
    ])
  }
})

test(
  'with reduced motion News and Awards arrive and answer hover without moving',
  { tag: '@phone' },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await watchMotionFromLoad(page)
    for (const path of ['/news', '/awards']) {
      expect(await arrive(page, path), path).toEqual([])
      if ((page.viewportSize()?.width ?? 0) <= 760) continue
      const holder = page.locator('[data-lift]').first()
      const photo = holder.locator('img')
      const hovered = await recordMotion(page, async () => {
        await holder.hover()
        await expect(photo).toHaveCSS('filter', 'brightness(1.08)')
      })
      expect(hovered, path).toEqual([])
      await expect(photo).toHaveCSS('transform', 'none')
      await page.mouse.move(0, 0)
    }
  },
)

test.describe('layout', () => {
  for (const width of [390, 768, 1440]) {
    test(`a year link lands on that year, clear of the header, at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 400 })
      await open(page, '/cn/awards#y2022')
      const header = await box(page.locator('.site-header'))
      const year = await box(page.locator('#y2022 .year'))
      expect(year.y).toBeGreaterThanOrEqual(header.y + header.height)
      expect(year.y).toBeLessThan(header.y + header.height + 40)
    })

    test(`the article's back link and title start below the header at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      for (const prefix of ['', '/cn']) {
        await open(page, `${prefix}/news/hills-of-light`)
        const header = await box(page.locator('.site-header'))
        for (const part of [page.locator('.story .back i'), page.locator('.story h1')]) {
          expect((await box(part)).y, prefix).toBeGreaterThanOrEqual(header.y + header.height)
        }
      }
    })
  }
})
