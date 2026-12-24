import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { findEditorFields } from '../../scripts/lib/output-checks'
import { OUT, SOFT, find, recordMotion, settled, type Motion } from './support/motion'
import { DEV } from './support/servers'

const VISIBLE = [
  'bodu-east-lane',
  'huishan-ancient-town',
  'jiangning-citizen-center',
  'fangxia-hotel',
  'taibai-valley',
  'yuan-jia-village',
  'usnisa-palace-zen-scenery',
  'han-culture-museum',
]
const tiles = (page: Page) => page.locator('.grid > a')
const filter = (page: Page) => page.locator('.category-filter')
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 760

async function chooseCategory(page: Page, name: string) {
  if (await filter(page).locator('.toggle').isVisible()) {
    await filter(page).locator('.toggle').click()
    await filter(page).locator('.sheet').getByRole('link', { name, exact: true }).click()
  } else {
    await filter(page).locator('.row').getByRole('link', { name, exact: true }).click()
  }
}

async function chooseOpenCategory(page: Page, name: string) {
  await filter(page)
    .locator(isPhone(page) ? '.sheet' : '.row')
    .getByRole('link', { name, exact: true })
    .click()
}

const placesOnScreen = (page: Page) =>
  tiles(page).evaluateAll((links) =>
    links
      .map((link) => ({ link, box: link.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.bottom > 0 && box.top < window.innerHeight)
      .map(({ link, box }) =>
        [link.querySelector('img')?.getAttribute('src'), box.left, box.top, box.width, box.height]
          .map((v) => (typeof v === 'number' ? Math.round(v) : v))
          .join(' '),
      ),
  )

const photoOf = (place: string) => place.split(' ')[0]
const timing = ({ duration, delay, easing }: Motion) => ({ duration, delay, easing })
const fadeOut = { duration: 120, delay: 0, easing: 'linear' }
const fadeIn = { duration: 160, delay: 160, easing: 'linear' }
const sheetDrops = (list: Motion[]) =>
  list.filter((m) => m.target.includes('.sheet') && m.property.startsWith('drop'))
const photoMotion = (list: Motion[]) =>
  list
    .filter((m) => m.target === 'img')
    .map((m) => ({ property: m.property, to: m.to, ...timing(m) }))
    .toSorted((a, b) => a.property.localeCompare(b.property))

async function switchLanguage(page: Page) {
  if (isPhone(page)) {
    await page.evaluate(() => {
      window.scrollTo(0, 0)
    })
    await page.locator('.site-header .burger').click()
    await page.locator('dialog[open] .language-switch').click()
  } else {
    await page.locator('.site-header .language-switch').click()
  }
}

const slugsOnGrid = async (page: Page) =>
  (
    await tiles(page).evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
  ).map((href) => href.split('/').pop())

test.describe('projects', () => {
  test('T008-1 every visible project opens from the grid, in both languages', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    for (const prefix of ['', '/cn']) {
      await page.goto(`${DEV}${prefix}/projects`)
      expect(await slugsOnGrid(page)).toEqual(VISIBLE)
      for (const slug of VISIBLE) {
        const response = await page.request.get(`${DEV}${prefix}/projects/${slug}`)
        expect(response.status(), slug).toBe(200)
      }
    }
    await tiles(page).nth(3).click()
    await expect(page).toHaveURL(/\/cn\/projects\/fangxia-hotel$/)
    await expect(page.locator('h1')).toHaveText('放下酒店')
  })

  test('T008-2 T008-6 each filter shows its projects; empty categories are left out', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects`)
    await page.waitForLoadState('networkidle')
    const names = await filter(page).locator('.row a').allTextContents()
    expect(names.map((name) => name.trim())).toEqual([
      'All',
      'Arts & Culture',
      'City & Landscape',
      'Hospitality',
    ])
    for (const [name, count] of [
      ['City & Landscape', 5],
      ['Hospitality', 1],
      ['Arts & Culture', 2],
      ['All', 8],
    ] as const) {
      await chooseCategory(page, name)
      await expect(tiles(page)).toHaveCount(count)
    }
  })

  test('a shared category link never shows the unfiltered grid while scripts load', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/_nuxt/*.js', async (route) => {
      await held
      await route.continue()
    })
    await page.goto(`${DEV}/projects?category=hospitality`, { waitUntil: 'commit' })
    await expect(page.locator('.grid')).toBeAttached()
    await expect(tiles(page).first()).toBeHidden()
    await expect(filter(page)).toBeHidden()
    await expect(page.locator('.site-header')).toBeVisible()
    await expect(page.locator('.site-footer')).toBeVisible()
    release()
    await expect(tiles(page)).toHaveCount(1)
    await expect(tiles(page).first()).toBeVisible({ timeout: 1000 })
    await expect(filter(page).locator('[aria-current]').first()).toHaveText('Hospitality')
  })

  test('an unknown category hides nothing, and Back or the menu from another page shows the list at once', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.route('**/_nuxt/*.js', (route) => route.abort())
    await page.goto(`${DEV}/projects?category=no-such-category`)
    await expect(tiles(page).first()).toBeVisible({ timeout: 1000 })
    await page.unroute('**/_nuxt/*.js')
    await page.goto(`${DEV}/projects?category=hospitality`)
    await expect(tiles(page)).toHaveCount(1)
    await tiles(page).first().click()
    await expect(page.locator('h1')).not.toHaveText('Projects')
    await page.goBack()
    await expect(tiles(page).first()).toBeVisible({ timeout: 500 })
    await expect(page.locator('.site-main')).toBeVisible({ timeout: 500 })

    await page.locator('.site-header nav').getByRole('link', { name: 'News' }).click()
    await expect(page).toHaveURL(/\/news$/)
    await page.locator('.site-header nav').getByRole('link', { name: 'Projects' }).click()
    await expect(page).toHaveURL(/category=hospitality/)
    await expect(page.locator('.site-header')).toBeVisible({ timeout: 500 })
    await expect(page.locator('h1')).toBeVisible({ timeout: 500 })
    await expect(tiles(page).first()).toBeVisible({ timeout: 500 })
  })

  test('the filter scrolls away; the header steps aside for text, never text on text, with little flicker and a soft phone fade @phone', async ({
    page,
    browserName,
  }) => {
    test.setTimeout(90_000)
    type Watched = Window & { overlaps?: string[]; changes?: number }
    const header = page.locator('.site > .site-header')
    const scrollBy = async (distance: number) => {
      await page.evaluate(async (by) => {
        for (let left = Math.abs(by); left > 0; left -= 8) {
          window.scrollBy(0, Math.sign(by) * Math.min(8, left))
          await new Promise(requestAnimationFrame)
        }
      }, distance)
      await page.waitForTimeout(500)
    }
    for (const prefix of ['', '/cn']) {
      await page.goto(`${DEV}${prefix}/projects`)
      await page.waitForLoadState('networkidle')
      await expect(header).not.toHaveClass(/aside/)
      expect(await page.locator('.site-main [style*="opacity"]').count()).toBe(0)
      await page.evaluate(() => {
        const watched = window as Watched
        watched.overlaps = []
        watched.changes = 0
        const shown = (el: Element | null) => {
          let opacity = 1
          for (; el && el !== document.documentElement; el = el.parentElement) {
            opacity *= Number(getComputedStyle(el).opacity)
          }
          return opacity
        }
        const bar = document.querySelector('.site > .site-header') as Element
        const range = document.createRange()
        let before = true
        let seenFor = 0
        let last = new Set<string>()
        const look = () => {
          const now = new Set<string>()
          const visible = shown(bar) > 0.5
          seenFor = visible === before ? 0 : seenFor + 1
          if (seenFor === 2) {
            watched.changes = (watched.changes ?? 0) + 1
            before = visible
            seenFor = 0
          }
          if (visible) {
            const words = [
              ...bar.querySelectorAll('.logo img, .nav a, .search-slot svg, .burger i'),
            ]
              .map((el) => el.getBoundingClientRect())
              .filter((r) => r.width > 0)
            const walker = document.createTreeWalker(
              document.querySelector('.site-main') as Node,
              4,
            )
            while (walker.nextNode()) {
              const node = walker.currentNode
              if (!node.textContent?.trim() || shown(node.parentElement) < 0.5) continue
              range.selectNodeContents(node)
              for (const line of range.getClientRects()) {
                const hit = words.some(
                  (w) =>
                    line.right > w.left &&
                    line.left < w.right &&
                    line.bottom > w.top &&
                    line.top < w.bottom,
                )
                if (hit) now.add(node.textContent.trim())
              }
            }
          }
          for (const text of now) if (last.has(text)) watched.overlaps?.push(`${scrollY}: ${text}`)
          last = now
          requestAnimationFrame(() => setTimeout(look))
        }
        look()
      })
      await scrollBy(832)
      await expect(header).toHaveClass(/gone|aside/)
      expect(
        await page.evaluate(
          () => document.querySelector('.category-filter')?.getBoundingClientRect().bottom ?? 0,
        ),
      ).toBeLessThan(0)
      if ((page.viewportSize()?.width ?? 1440) <= 760) {
        const fade = await header.evaluate((bar) => ({
          solid: getComputedStyle(bar).backgroundImage,
          image: getComputedStyle(bar, '::after').backgroundImage,
        }))
        expect(fade.solid).toBe('none')
        expect(fade.image).toMatch(/rgba\(11, 11, 13, 0\)\)$/)
      }
      await scrollBy(-896)
      await expect(header).not.toHaveClass(/gone|aside/)
      const seen = await page.evaluate(() => ({
        overlaps: (window as Watched).overlaps,
        changes: (window as Watched).changes,
      }))
      expect(seen.overlaps).toEqual([])
      expect(seen.changes).toBeLessThanOrEqual(4)
    }

    if (browserName !== 'chromium') return
    await scrollBy(600)
    await expect(header).toHaveClass(/gone|aside/)
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      if (await page.evaluate(() => !!document.activeElement?.closest('.site-header'))) break
    }
    await expect(header).toHaveCSS('opacity', '1')
  })

  test('scrolling up with the wheel near where the header returns finishes the way by itself, and a key press stops it', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects`)
    await page.waitForLoadState('networkidle')
    const line = await page.evaluate(() => {
      const main = document.querySelector('.site-main') as HTMLElement
      main.insertAdjacentHTML(
        'beforeend',
        `<div style="height:900px"></div><p id="block" style="margin:0 20px;font-size:20px;line-height:40px">${'Lighting '.repeat(400)}</p><div style="height:1500px"></div>`,
      )
      const logo = document.querySelector('.site-header .logo img') as Element
      return logo.getBoundingClientRect().bottom + 8
    })
    const blockTop = () =>
      page.evaluate(() => document.querySelector('#block')?.getBoundingClientRect().top ?? 0)
    await page.evaluate(
      (by) => {
        window.scrollBy(0, by)
      },
      (await blockTop()) - line + 260,
    )
    await page.waitForTimeout(400)
    await page.mouse.move(400, 400)
    const y = () => page.evaluate(() => scrollY)
    let stopped = false
    for (let i = 0; i < 12 && !stopped; i++) {
      await page.mouse.wheel(0, -30)
      let base = await y()
      for (let still = 0; still < 2;) {
        await page.waitForTimeout(25)
        const now = await y()
        still = now === base ? still + 1 : 0
        base = now
      }
      for (let poll = 0; poll < 20; poll++) {
        await page.waitForTimeout(15)
        if (base - (await y()) <= 2) continue
        await page.keyboard.press('Shift')
        const at = await y()
        await page.waitForTimeout(150)
        expect(Math.abs((await y()) - at)).toBeLessThanOrEqual(1)
        stopped = true
        break
      }
    }
    expect(stopped).toBe(true)
  })

  test('T008-2 previous and next follow list order and wrap', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects/bodu-east-lane`)
    const pager = page.locator('.pager a')
    await expect(pager.nth(0)).toHaveAttribute('href', '/projects/han-culture-museum')
    await expect(pager.nth(1)).toHaveAttribute('href', '/projects/huishan-ancient-town')
  })

  test('the location shows the long address under the place', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects/bodu-east-lane`)
    await expect(page.locator('.facts div').first().locator('dd')).toHaveText([
      'Zhengzhou, China',
      'Southern part of the Shang Dynasty royal city ruins',
    ])
  })

  test('T008-3 a hidden project is in no list and its address gives 404', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'same in every browser')
    await page.goto(`${DEV}/projects`)
    expect(await slugsOnGrid(page)).not.toContain('lakeside-office')
    expect((await page.request.get(`${DEV}/projects/lakeside-office`)).status()).toBe(404)
    await page.goto(`${DEV}/projects/taibai-valley`)
    await expect(page.locator(`a[href$="/lakeside-office"]`)).toHaveCount(0)
  })

  test('T008-4 Back from a project returns to the same category and place', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 1440, height: 420 })
    await page.goto(`${DEV}/projects`)
    await page.waitForLoadState('networkidle')
    await chooseCategory(page, 'City & Landscape')
    await expect(page).toHaveURL(/category=city-and-landscape/)
    const place = 150
    await page.evaluate((top) => {
      window.scrollTo({ top, behavior: 'instant' })
    }, place)
    await tiles(page).last().dispatchEvent('click')
    await expect(page).toHaveURL(/\/projects\/yuan-jia-village$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/projects\?category=city-and-landscape$/)
    await expect(tiles(page)).toHaveCount(5)
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(place)
  })

  test('Back to Awards returns once, to the place on Awards', async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 1440, height: 420 })
    await page.goto(`${DEV}/`)
    await page.goto(`${DEV}/awards`)
    await page.waitForLoadState('networkidle')
    const award = page.locator('.awards-page a[href$="/projects/fangxia-hotel"]').last()
    await award.scrollIntoViewIfNeeded()
    const place = await page.evaluate(() => Math.round(window.scrollY))
    expect(place).toBeGreaterThan(0)
    await award.click()
    await expect(page).toHaveURL(/\/projects\/fangxia-hotel$/)
    await page.locator('.project-page .back').dblclick()
    await expect(page).toHaveURL(/\/awards$/)
    await expect
      .poll(() => page.evaluate(() => Math.round(window.scrollY)))
      .toBeGreaterThan(place - 4)
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBeLessThan(place + 4)
    await expect(page).toHaveURL(/\/awards$/)
  })

  test(
    'T008-5 the category survives the menu and a language switch',
    { tag: '@phone' },
    async ({ page }) => {
      await page.goto(`${DEV}/projects`)
      await page.waitForLoadState('networkidle')
      await chooseCategory(page, 'Arts & Culture')
      await expect(tiles(page)).toHaveCount(2)
      await tiles(page).first().click()
      await expect(page.locator('h1')).toContainText('Usnisa Palace')
      if (isPhone(page)) {
        await page.locator('.site-header .burger').click()
        await page.locator('dialog[open]').getByRole('link', { name: 'Projects' }).click()
      } else {
        await page.locator('.site-header nav').getByRole('link', { name: 'Projects' }).click()
      }
      await expect(page).toHaveURL(/\/projects\?category=arts-and-culture$/)
      await expect(tiles(page)).toHaveCount(2)

      await switchLanguage(page)
      await expect(page).toHaveURL(/\/cn\/projects\?category=arts-and-culture$/)
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
      await expect(tiles(page)).toHaveCount(2)
      await expect(filter(page).locator('[aria-current]').first()).toHaveText('文化艺术')
      await switchLanguage(page)
      await expect(page).toHaveURL(/\/projects\?category=arts-and-culture$/)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    },
  )

  test('T008-7 a project with no year, no text and one photo has no gaps or empty labels', async ({
    page,
  }) => {
    await page.goto(`${DEV}/projects/han-culture-museum`)
    const facts = page.locator('.facts dt')
    await expect(facts).toHaveText(['Location', 'Category'])
    await expect(page.locator('.body p')).toHaveCount(0)
    await expect(page.locator('.viewer .count')).toHaveCount(0)
    await page.goto(`${DEV}/projects`)
    await expect(tiles(page).last().locator('.place')).toHaveText('Hanzhong, China')
  })

  test(
    'a category shows as chosen at once, and the last click wins while its photos load',
    { tag: '@phone' },
    async ({ page }) => {
      const held: Promise<void>[] = []
      let release = () => {}
      const hold = async () => {
        await page.unroute('**/photos/**')
        held.length = 0
        const gate = new Promise<void>((resolve) => {
          release = resolve
        })
        await page.route('**/photos/**', (route) => {
          held.push(gate.then(() => route.continue()))
        })
      }
      const landed = async () => {
        release()
        await Promise.all(held)
        await page.waitForLoadState('networkidle')
        await page.waitForFunction(() => [...document.images].every((image) => image.complete))
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        )
        await settled(page)
      }

      await page.goto(`${DEV}/projects`)
      await page.waitForLoadState('networkidle')
      const all = await tiles(page).count()
      await hold()
      await chooseCategory(page, 'Hospitality')
      const chosen = isPhone(page)
        ? filter(page).locator('.toggle')
        : filter(page).locator('.row [aria-current]')
      await expect(chosen).toHaveText('Hospitality')
      await expect(tiles(page)).toHaveCount(all)
      await chooseCategory(page, 'All')
      await landed()
      await expect(page).toHaveURL(/\/projects$/)
      await expect(tiles(page)).toHaveCount(all)

      await hold()
      await chooseCategory(page, 'Hospitality')
      await page
        .locator('.site > .site-header a[href$="/news"]')
        .first()
        .evaluate((a: HTMLAnchorElement) => {
          a.click()
        })
      await landed()
      await expect(page).toHaveURL(/\/news$/)
    },
  )

  test(
    'choosing a category dissolves a still of the old grid over the new one, fading only the labels of tiles that moved',
    { tag: '@phone' },
    async ({ page }) => {
      await page.goto(`${DEV}/projects`)
      await page.waitForLoadState('networkidle')
      if (isPhone(page)) {
        const opened = await recordMotion(page, () => filter(page).locator('.toggle').click())
        expect(sheetDrops(opened).map(timing)).toEqual([{ duration: 240, delay: 0, easing: OUT }])
      }
      const before = await placesOnScreen(page)
      const stillTiles = page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            new MutationObserver((_, observer) => {
              const count = document.querySelectorAll('[data-grid-still] > .grid > *').length
              if (!count) return
              observer.disconnect()
              resolve(count)
            }).observe(document.body, { childList: true, subtree: true })
          }),
      )
      const list = await recordMotion(page, async () => {
        await chooseOpenCategory(page, 'City & Landscape')
        expect(await stillTiles).toBe(8)
        await expect(tiles(page)).toHaveCount(5)
        await expect(page.locator('[data-grid-still]')).toHaveCount(0)
      })
      const after = await placesOnScreen(page)
      const stayed = new Set(before.filter((place) => after.includes(place)).map(photoOf))
      const still = list.filter((m) => m.target === 'div' && m.property === 'opacity')
      const labels = find(list, 'span.label', 'opacity')
      expect(still.map(timing)).toEqual([{ duration: 320, delay: 0, easing: SOFT }])
      expect(labels.filter((m) => m.delay === 0).map(timing)).toEqual(
        before.filter((place) => !stayed.has(photoOf(place))).map(() => fadeOut),
      )
      expect(labels.filter((m) => m.delay > 0).map(timing)).toEqual(
        after.filter((place) => !before.includes(place)).map(() => fadeIn),
      )
      for (const label of labels) {
        expect(Math.abs(label.start - (still[0]?.start ?? 0))).toBeLessThanOrEqual(40)
      }
      expect(find(list, /./, 'opacity')).toHaveLength(still.length + labels.length)
      expect(list.filter((m) => m.target.startsWith('img'))).toEqual([])
    },
  )

  test('hovering a tile slowly lifts its photo after a pause, and it settles back faster', async ({
    page,
  }) => {
    await page.goto(`${DEV}/projects`)
    await page.waitForLoadState('networkidle')
    const photo = tiles(page).first().locator('img')
    const lift = await recordMotion(page, async () => {
      await tiles(page).first().hover()
      await expect(photo).toHaveCSS('transform', 'matrix(1.04, 0, 0, 1.04, 0, 0)')
    })
    const slow = { duration: 2400, delay: 150, easing: 'cubic-bezier(0.33,0,0.2,1)' }
    expect(photoMotion(lift)).toEqual([
      { property: 'filter', to: 'brightness(1.08)', ...slow },
      { property: 'transform', to: 'scale(1.04)', ...slow },
    ])
    const fall = await recordMotion(page, async () => {
      await page.mouse.move(0, 0)
      await expect(photo).toHaveCSS('transform', 'none')
    })
    const back = { duration: 1400, delay: 0, easing: SOFT }
    expect(photoMotion(fall)).toEqual([
      { property: 'filter', to: 'none', ...back },
      { property: 'transform', to: 'none', ...back },
    ])
  })

  test(
    'on a phone the category list drops over a still shade, and a tap on the shade closes it',
    { tag: '@phone' },
    async ({ page }) => {
      test.skip(!isPhone(page), 'phone only')
      await page.goto(`${DEV}/projects`)
      await page.waitForLoadState('networkidle')
      const opened = await recordMotion(page, async () => {
        await filter(page).locator('.toggle').click()
        await expect(filter(page).locator('.sheet')).toBeVisible()
      })
      expect(
        opened.map((m) => [
          m.target.split('.')[0],
          m.property.replace(/-[0-9a-f]{8}$/, ''),
          m.duration,
          m.delay,
          m.easing,
        ]),
      ).toEqual(
        expect.arrayContaining([
          ['button', 'fade-in', 220, 0, 'ease'],
          ['ul#category-sheet', 'drop', 240, 0, OUT],
        ]),
      )
      await page.mouse.click(20, (page.viewportSize()?.height ?? 800) - 20)
      await expect(filter(page).locator('.sheet')).toBeHidden()
    },
  )

  test(
    'with reduced motion the category switch and tile hover do not move',
    { tag: '@phone' },
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`${DEV}/projects`)
      await page.waitForLoadState('networkidle')
      const switched = await recordMotion(page, async () => {
        await chooseCategory(page, 'Hospitality')
        await expect(tiles(page)).toHaveCount(1)
      })
      expect(switched).toEqual([])
      if (isPhone(page)) return
      const photo = tiles(page).first().locator('img')
      const hovered = await recordMotion(page, async () => {
        await tiles(page).first().hover()
        await expect(photo).toHaveCSS('filter', 'brightness(1.08)')
      })
      expect(hovered).toEqual([])
      await expect(photo).toHaveCSS('transform', 'none')
    },
  )
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test.skip(({ browserName }) => browserName !== 'chromium', 'same in every browser')

  test('T008-8 titles, text and photos are in the built pages', async ({ page }) => {
    await page.goto(`${DEV}/cn/projects`)
    await expect(tiles(page)).toHaveCount(VISIBLE.length)
    await expect
      .poll(async () => (await tiles(page).first().textContent())?.replaceAll('\u2060', ''))
      .toContain('亳都东巷老街')
    await expect(tiles(page).first().locator('img')).toHaveAttribute('srcset', /\.webp/)
    await page.goto(`${DEV}/projects/fangxia-hotel`)
    await expect(page.locator('h1')).toHaveText('Fangxia Hotel')
    await expect(page.locator('.body')).toContainText('letting go of mundane desires')
    await expect(page.locator('.viewer img').first()).toHaveAttribute('srcset', /\.webp/)
  })
})

test('T008-9 the built site carries no editor-only fields', ({ page }) => {
  test.skip(page.context().browser()?.browserType().name() !== 'chromium' || isPhone(page))
  const root = 'node_modules/.cache/dev-site/public'
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.(html|json)$/.test(path) && statSync(join(root, path)).isFile())
    .map((path) => ({ path, size: 0, text: readFileSync(join(root, path), 'utf8') }))
  expect(files.some((file) => file.path.endsWith('_payload.json'))).toBe(true)
  expect(findEditorFields(files, new Set())).toEqual([])
})
