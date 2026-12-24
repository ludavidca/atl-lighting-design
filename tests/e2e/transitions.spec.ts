import { existsSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { viewportWidth } from './support/layout'
import { find, OUT, recordMotion, settled, SOFT, type Motion } from './support/motion'
import { DEV } from './support/servers'

declare global {
  interface Window {
    langAt?: number
    wordsBackAt?: number
  }
}

const FRAME = 40
const page$ = /^(main#main|footer\.site-footer)/

const idle = (page: Page) =>
  page.waitForFunction(
    () => !document.documentElement.matches('.leaving, .direct, .relanging, .vt-page'),
  )

const headerLink = (page: Page, path: string) =>
  page.locator(`.site > .site-header .nav a[href$="${path}"]`)

async function go(page: Page, path: string, url: RegExp) {
  await headerLink(page, path).click()
  await expect(page).toHaveURL(url)
  await idle(page)
}

const fades = (list: Motion[]) =>
  list.filter((m) => m.property === 'opacity' && page$.test(m.target))
const unmoved = (list: Motion[]) =>
  list.filter((m) => m.property !== 'color' && !page$.test(m.target))
const pseudo = (list: Motion[], name: string) =>
  list.filter((m) => m.pseudo === `::view-transition-${name}` && m.target.includes('vt-page'))

const fadeOut = { property: 'opacity', from: '1', to: '0', duration: 160, delay: 0, easing: SOFT }
const fadeIn = { property: 'opacity', from: '0', to: '1', duration: 320, delay: 0, easing: OUT }

async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await settled(page)
}

const isPhone = (page: Page) => viewportWidth(page) < 761

async function switchLanguage(page: Page) {
  if (isPhone(page)) {
    await page.locator('.site > .site-header .burger').click()
    await expect(page.locator('dialog[open]')).toBeVisible()
    await settled(page)
  }
  await page
    .locator(
      isPhone(page) ? 'dialog[open] .language-switch' : '.site > .site-header .language-switch',
    )
    .first()
    .click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await idle(page)
}

test.describe('page changes', () => {
  test('a page change fades the page out quickly, then in, while the header stays', async ({
    page,
  }) => {
    await open(page, '/contact')
    const list = await recordMotion(page, () => go(page, '/projects', /\/projects$/))
    for (const part of ['main#main', 'footer.site-footer']) {
      const [out, back, ...more] = find(list, part, 'opacity')
      expect(out).toMatchObject(fadeOut)
      expect(back).toMatchObject(fadeIn)
      expect(more).toEqual([])
      expect(back.start - out.start).toBeGreaterThanOrEqual(160 + 60 - FRAME)
    }
    expect(unmoved(list)).toEqual([])
  })

  test('News and Awards arrive by themselves after the page fades out', async ({ page }) => {
    await open(page, '/contact')
    for (const [path, url] of [
      ['/news', /\/news$/],
      ['/awards', /\/awards$/],
    ] as const) {
      const list = await recordMotion(page, () => go(page, path, url))
      expect(find(list, 'main#main', 'opacity')).toEqual([expect.objectContaining(fadeOut)])
      expect(find(list, 'footer.site-footer', 'opacity')).toEqual([
        expect.objectContaining(fadeOut),
      ])
    }
  })

  test('opening a project carries its photo onto the page, and going back carries it home', async ({
    page,
  }) => {
    await open(page, '/projects')
    const opening = await recordMotion(page, async () => {
      await page.locator('.site-main a[href*="/projects/"]:has(img)').first().click()
      await expect(page).toHaveURL(/\/projects\/[^/]+$/)
      await idle(page)
    })
    const travel = { duration: 640, delay: 0, easing: OUT }
    expect(pseudo(opening, 'group(carry)')).toEqual([expect.objectContaining(travel)])
    expect(pseudo(opening, 'new(root)')).toEqual([
      expect.objectContaining({ ...fadeIn, property: 'fade-in' }),
    ])
    expect(pseudo(opening, 'old(root)')).toEqual([])
    expect(fades(opening)).toEqual([])

    const back = await recordMotion(page, async () => {
      await page.locator('.site-main a.back').click()
      await expect(page.locator('main#main .grid > a').first()).toBeVisible()
      await idle(page)
    })
    expect(pseudo(back, 'group(carry)')).toEqual([expect.objectContaining(travel)])
    expect(fades(back)).toEqual([])
  })

  test(
    'the language switch fades the words out and back, changing language once they are gone',
    { tag: '@phone' },
    async ({ page }) => {
      await open(page, '/news')
      const list = await recordMotion(page, async () => {
        await page.evaluate(() => {
          const origin = window.__motion?.origin ?? 0
          const html = document.documentElement
          const lang = html.lang
          new MutationObserver(() => {
            const now = performance.now() - origin
            if (html.lang !== lang) window.langAt ??= now
            if (window.wordsBackAt === undefined && html.classList.contains('relang')) return
            if (html.classList.contains('relanging')) window.wordsBackAt ??= now
          }).observe(html, { attributeFilter: ['lang', 'class'] })
        })
        await switchLanguage(page)
      })
      const [out, back] = find(list, 'div.site', 'color')
      expect(out).toMatchObject({ duration: 160, easing: OUT, to: 'rgba(0, 0, 0, 0)' })
      expect(back).toMatchObject({ duration: 320, easing: OUT, from: 'rgba(0, 0, 0, 0)' })
      const { langAt = 0, wordsBackAt = 0 } = await page.evaluate(() => ({
        langAt: window.langAt,
        wordsBackAt: window.wordsBackAt,
      }))
      expect(langAt).toBeGreaterThanOrEqual(out.start + 160 - FRAME)
      expect(wordsBackAt).toBeGreaterThanOrEqual(langAt)
      expect(fades(list)).toEqual([])
      expect(list.filter((m) => /^(img|picture)/.test(m.target) && m.property !== 'color')).toEqual(
        [],
      )
    },
  )

  test(
    'after a menu link the header still fades out on the way down',
    { tag: '@phone' },
    async ({ page }) => {
      test.skip(!isPhone(page), 'phone only')
      await open(page, '/news')
      await page.locator('.site-header .burger').click()
      await page.locator('dialog[open] .links a[href$="/awards"]').click()
      await expect(page).toHaveURL(/\/awards$/)
      await idle(page)
      for (const y of [100, 200, 300]) {
        await page.evaluate((top) => {
          window.dispatchEvent(new Event('touchmove'))
          window.scrollTo({ top, behavior: 'instant' })
        }, y)
        await page.waitForFunction((top) => window.scrollY === top, y)
      }
      await expect(page.locator('.site-header')).toHaveClass(/gone/)
      await expect(page.locator('.site-header')).toHaveCSS('opacity', '0')
    },
  )

  for (const reducedMotion of ['no-preference', 'reduce'] as const)
    test(`an award opens its project on the award's own photo, kept through a language switch (${reducedMotion} motion)`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion })
      const { awards } = JSON.parse(readFileSync('content/awards.json', 'utf8')) as {
        awards: { image?: { id: string }; projects?: string[] }[]
      }
      const candidates = awards.flatMap(({ image, projects = [] }) =>
        projects.flatMap((slug) => {
          const file = `content/projects/${slug}.json`
          if (!image || !existsSync(file)) return []
          const project = JSON.parse(readFileSync(file, 'utf8')) as {
            hidden?: boolean
            images: { id: string }[]
          }
          const at = project.images.findIndex((photo) => photo.id === image.id)
          return !project.hidden && at > 0
            ? [{ id: image.id, at, total: project.images.length }]
            : []
        }),
      )
      await open(page, '/awards')
      const entryWith = (id: string) =>
        page.locator(`a.entry:has(img[srcset*="${id}"], img[src*="${id}"])`).first()
      let picked: (typeof candidates)[number] | undefined
      for (const candidate of candidates)
        if ((await entryWith(candidate.id).count()) > 0) {
          picked = candidate
          break
        }
      test.skip(!picked, 'no award on the page uses a later photo of its project')
      if (!picked) return
      const entry = entryWith(picked.id)
      await entry.scrollIntoViewIfNeeded()
      await entry.click()
      await expect(page).toHaveURL(/\/projects\/.+/)
      const count = page.locator('.viewer .bar .count')
      await expect(count).toHaveText(`${picked.at + 1} / ${picked.total}`)
      await page.locator('.site > .site-header .language-switch').first().click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
      await expect(count).toHaveText(`${picked.at + 1} / ${picked.total}`)
    })

  test('a link to the page already open scrolls to the top without a fade', async ({ page }) => {
    await open(page, '/news')
    await page.evaluate(() => {
      window.scrollTo(0, 60)
    })
    await page.waitForFunction(() => window.scrollY === 60)
    const list = await recordMotion(page, async () => {
      await headerLink(page, '/news').click()
      await page.waitForFunction(() => window.scrollY === 0)
    })
    await expect(page).toHaveURL(/\/news$/)
    expect(fades(list)).toEqual([])
  })

  test('a click on another link during a page change ends on that page, fully shown at once', async ({
    page,
  }) => {
    await open(page, '/projects')
    await headerLink(page, '/news').click()
    await page.waitForFunction(() => document.documentElement.classList.contains('leaving'))
    await headerLink(page, '/projects').click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.locator('html')).not.toHaveClass(/leaving|relang/)
    await settled(page)
    await expect(page.locator('main#main')).toHaveCSS('opacity', '1')
  })

  for (const [start, lang, next, other] of [
    ['/news', 'en', '/news', '/projects'],
    ['/cn/news', 'zh-Hans', '/cn/news', '/cn/projects'],
  ] as const)
    for (const [label, link] of [
      ['the same page', next],
      ['another page', other],
    ] as const)
      test(`a link to ${label} during a language switch on ${start} lands in its own language, fully shown`, async ({
        page,
      }) => {
        test.skip(isPhone(page), 'the language switch sits in the phone menu')
        await open(page, start)
        await page.route('**/_i18n/**/messages.json', async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 600))
          await route.continue()
        })
        await page.locator('.site > .site-header .language-switch').first().click()
        await page.waitForFunction(() => document.documentElement.classList.contains('relang'))
        await page.locator(`.site > .site-header .nav a[href="${link}"]`).click()
        await page.waitForFunction(
          () =>
            !document.documentElement.matches('.leaving, .direct, .relanging, .relang, .vt-page'),
        )
        await settled(page)
        expect(new URL(page.url()).pathname).toBe(link)
        await expect(page.locator('html')).toHaveAttribute('lang', lang)
        await expect(page.locator('.site')).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)')
        await headerLink(page, '/contact').click()
        await expect(page).toHaveURL(/\/contact$/)
        await idle(page)
        await settled(page)
        await expect(page.locator('html')).toHaveAttribute('lang', lang)
        await expect(page.locator('.site')).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)')
      })

  test('on a slow connection the language switch fades the words out only once', async ({
    page,
  }) => {
    await open(page, '/news')
    await page.route('**/_i18n/**/cn/messages.json', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await route.continue()
    })
    const list = await recordMotion(page, () => switchLanguage(page))
    expect(find(list, 'div.site', 'color').map((m) => m.to)).toEqual([
      'rgba(0, 0, 0, 0)',
      'rgb(236, 232, 225)',
    ])
  })

  test('a language switch right after a page link fades the words out only once', async ({
    page,
  }) => {
    await open(page, '/news')
    await page.route('**/_i18n/**/cn/messages.json', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      await route.continue()
    })
    const list = await recordMotion(page, async () => {
      await headerLink(page, '/projects').evaluate((link: HTMLAnchorElement) => {
        link.click()
        setTimeout(() => {
          document.querySelector<HTMLElement>('.site > .site-header .language-switch')?.click()
        }, 60)
      })
      await expect(page).toHaveURL(/\/cn\/news$/)
      await idle(page)
    })
    expect(find(list, 'div.site', 'color').map((m) => m.to)).toEqual([
      'rgba(0, 0, 0, 0)',
      'rgb(236, 232, 225)',
    ])
  })

  test('a language download that stalls gives the page back, and still switches if it arrives', async ({
    page,
  }) => {
    await open(page, '/news')
    let arrive = () => {}
    const stalled = new Promise<void>((resolve) => (arrive = resolve))
    await page.route('**/_i18n/**/cn/messages.json', async (route) => {
      await stalled
      await route.continue()
    })
    const site = page.locator('.site')
    await page.locator('.site > .site-header .language-switch').first().click()
    await expect(site).toHaveCSS('color', 'rgba(0, 0, 0, 0)')
    await expect(site).toHaveCSS('color', 'rgb(236, 232, 225)', { timeout: 12_000 })
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    arrive()
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
    await idle(page)
    await expect(site).toHaveCSS('color', 'rgb(236, 232, 225)')
  })

  for (const [start, lang, name] of [
    ['/news', 'en', 'the News link'],
    ['/cn/news', 'zh-Hans', 'the News link'],
    ['/', 'en', 'the logo'],
  ] as const)
    test(`${name} on ${start} during a stalled language switch gives the words back at once`, async ({
      page,
    }) => {
      test.skip(isPhone(page), 'the language switch sits in the phone menu')
      await open(page, start)
      let arrive = () => {}
      const stalled = new Promise<void>((resolve) => (arrive = resolve))
      await page.route('**/_i18n/**/messages.json', async (route) => {
        await stalled
        await route.continue()
      })
      const site = page.locator('.site')
      const shown = await site.evaluate((el) => getComputedStyle(el).color)
      await page.locator('.site > .site-header .language-switch').first().click()
      await expect(site).toHaveCSS('color', 'rgba(0, 0, 0, 0)')
      await page.locator(`.site > .site-header a[href="${start}"]`).first().click()
      await expect(site).toHaveCSS('color', shown, { timeout: 1000 })
      const answered = page.waitForResponse('**/_i18n/**/messages.json')
      arrive()
      await answered
      await idle(page)
      await settled(page)
      expect(new URL(page.url()).pathname).toBe(start)
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(site).toHaveCSS('color', shown)
    })

  test('a second click on the language switch during a slow download fades the words out only once', async ({
    page,
  }) => {
    test.skip(isPhone(page), 'the language switch sits in the phone menu')
    await open(page, '/news')
    let arrive = () => {}
    const held = new Promise<void>((resolve) => (arrive = resolve))
    await page.route('**/_i18n/**/cn/messages.json', async (route) => {
      await held
      await route.continue()
    })
    const list = await recordMotion(page, async () => {
      const language = page.locator('.site > .site-header .language-switch').first()
      await language.click()
      await expect(page.locator('.site')).toHaveCSS('color', 'rgba(0, 0, 0, 0)')
      await language.click()
      arrive()
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
      await idle(page)
    })
    expect(find(list, 'div.site', 'color').map((m) => m.to)).toEqual([
      'rgba(0, 0, 0, 0)',
      'rgb(236, 232, 225)',
    ])
  })

  for (const order of ['switch first', 'link first'] as const)
    test(`on a slow connection, a page link and a language switch (${order}) end on the last one, fully shown`, async ({
      page,
    }) => {
      test.skip(isPhone(page), 'the language switch sits in the phone menu')
      await open(page, '/news')
      const late = (pattern: string, ms: number) =>
        page.route(pattern, async (route) => {
          await new Promise((resolve) => setTimeout(resolve, ms))
          await route.continue()
        })
      await late('**/_i18n/**/cn/messages.json', 900)
      await late('**/projects/_payload.json*', 2000)
      const language = page.locator('.site > .site-header .language-switch').first()
      const projects = headerLink(page, '/projects')
      if (order === 'switch first') {
        await language.click()
        await page.waitForFunction(() => document.documentElement.classList.contains('relang'))
        await projects.click()
      } else {
        await projects.click()
        await page.waitForFunction(() => document.documentElement.classList.contains('leaving'))
        await language.click()
      }
      const [path, lang] = order === 'switch first' ? ['/projects', 'en'] : ['/cn/news', 'zh-Hans']
      await expect.poll(() => new URL(page.url()).pathname).toBe(path)
      await page.waitForFunction(
        () => !document.documentElement.matches('.leaving, .direct, .relanging, .relang, .vt-page'),
      )
      await settled(page)
      expect(new URL(page.url()).pathname).toBe(path)
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page.locator('.site')).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)')
      await expect(page.locator('main#main')).toHaveCSS('opacity', '1')
    })

  for (const next of ['the language switch', 'the current page link'] as const)
    test(`a page link overtaken by ${next} never fades the page when its data arrives late`, async ({
      page,
    }) => {
      test.skip(isPhone(page), 'the language switch sits in the phone menu')
      await open(page, '/news')
      let arrive = () => {}
      const held = new Promise<void>((resolve) => (arrive = resolve))
      await page.route('**/projects/_payload.json*', async (route) => {
        await held
        await route.continue()
      })
      const asked = page.waitForRequest('**/projects/_payload.json*')
      await headerLink(page, '/projects').click()
      await asked
      const [link, path] =
        next === 'the language switch'
          ? [page.locator('.site > .site-header .language-switch').first(), '/cn/news']
          : [headerLink(page, '/news'), '/news']
      await link.click()
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(page.locator('html')).not.toHaveClass(/leaving|relang/)
      await settled(page)
      const late = await recordMotion(page, async () => {
        const answered = page.waitForResponse('**/projects/_payload.json*')
        arrive()
        await (await answered).finished()
        await page.waitForTimeout(500)
      })
      expect(late).toEqual([])
      expect(new URL(page.url()).pathname).toBe(path)
      await expect(page.locator('main#main')).toHaveCSS('opacity', '1')
    })

  for (const pending of ['language switch', 'page link'] as const)
    test(`a category chosen while a ${pending} is still loading shows the page at once`, async ({
      page,
    }) => {
      test.skip(isPhone(page), 'the language switch sits in the phone menu')
      await open(page, '/projects')
      await page.route(/_i18n\/.*messages\.json|\/contact\/_payload\.json/, () => undefined)
      const html = page.locator('html')
      if (pending === 'language switch') {
        await page.locator('.site > .site-header .language-switch').first().click()
        await expect(html).toHaveClass(/relang/)
      } else {
        await headerLink(page, '/contact').click()
        await expect(html).toHaveClass(/leaving/)
      }
      await page.locator('.category-filter .row a:not(.on)').first().click()
      await expect(html).not.toHaveClass(/leaving|relang/, { timeout: 1000 })
      await expect(page).toHaveURL(/\/projects\?category=/)
    })

  test('Back while a page is still loading goes back, fully shown, and stays so when the data arrives', async ({
    page,
  }) => {
    test.skip(isPhone(page), 'the menu links sit in the phone menu')
    await open(page, '/news')
    await go(page, '/projects', /\/projects$/)
    let arrive = () => {}
    const held = new Promise<void>((resolve) => (arrive = resolve))
    await page.route('**/contact/_payload.json*', async (route) => {
      await held
      await route.continue()
    })
    const asked = page.waitForRequest('**/contact/_payload.json*')
    await headerLink(page, '/contact').click()
    await asked
    await page.goBack()
    await expect(page).toHaveURL(/\/news$/)
    await idle(page)
    await settled(page)
    const late = await recordMotion(page, async () => {
      const answered = page.waitForResponse('**/contact/_payload.json*')
      arrive()
      await (await answered).finished()
      await page.waitForTimeout(500)
    })
    expect(late).toEqual([])
    await expect(page.locator('main#main')).toHaveCSS('opacity', '1')
  })

  test('two quick clicks end on the page asked for, at the top and fully shown', async ({
    page,
  }) => {
    await open(page, '/contact')
    await headerLink(page, '/projects').evaluate((a: HTMLAnchorElement) => {
      a.click()
      a.click()
    })
    await expect(page).toHaveURL(/\/projects$/)
    await idle(page)
    await settled(page)
    await expect(page.locator('main#main')).toHaveCSS('opacity', '1')
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('Back during a page change returns to a fully shown page', async ({ page }) => {
    await open(page, '/contact')
    await headerLink(page, '/projects').click()
    await expect(page).toHaveURL(/\/projects$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/contact$/)
    await idle(page)
    await settled(page)
    await expect(page.locator('main#main')).toHaveCSS('opacity', '1')
    await expect(page.locator('footer.site-footer')).toHaveCSS('opacity', '1')
  })

  test('with reduced motion a page change and the language switch happen at once', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page, '/contact')
    expect(await recordMotion(page, () => go(page, '/projects', /\/projects$/))).toEqual([])
    expect(await recordMotion(page, () => switchLanguage(page))).toEqual([])
  })
})

test.describe('loading', () => {
  const parts = '[data-reveal] > *'
  const photos = '[data-reveal] > :is(img, [data-reveal-photo])'
  const openReveal = async (page: Page) => {
    await page.locator('.site-main a.link[href$="/dev/reveal"]').click()
    await expect(page).toHaveURL(/dev\/reveal/)
  }
  const allShown = async (page: Page) => {
    await expect(page.locator('[data-reveal-root][data-revealed]')).toBeAttached()
    await page.waitForFunction(() => [...document.images].every((image) => image.complete))
    await expect
      .poll(async () => {
        await settled(page)
        return page.evaluate(
          (selector) =>
            [...document.querySelectorAll(selector)].every(
              (el) => getComputedStyle(el).opacity === '1',
            ),
          parts,
        )
      })
      .toBe(true)
    return true
  }

  test('the first load ends with every photo and line fully shown', async ({ page }) => {
    await page.goto(`${DEV}/dev/reveal`)
    expect(await allShown(page)).toBe(true)
  })

  for (const path of ['/dev/reveal', '/news'])
    test(`before any script runs ${path} paints in low light, and lifts by itself if scripts never come`, async ({
      page,
    }) => {
      await page.route('**/_nuxt/*.js', (route) => route.abort())
      await page.goto(`${DEV}${path}`)
      const photo = page.locator(photos).first()
      await expect(photo).toHaveCSS('opacity', '0.22')
      await settled(page)
      await expect(page.locator('.site')).toHaveCSS('opacity', '1')
      await expect(page.locator(parts).first()).toHaveCSS('opacity', '1')
      await expect(photo).toHaveCSS('opacity', '1')
    })

  for (const reducedMotion of ['no-preference', 'reduce'] as const)
    test(`if scripts never come, Home, Projects and Contact still show (${reducedMotion} motion)`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion })
      await page.route('**/_nuxt/*.js', (route) => route.abort())
      for (const path of ['/', '/projects', '/contact']) {
        await page.goto(path)
        await settled(page)
        await expect(page.locator('.site')).toHaveCSS('opacity', '1')
      }
      await page.goto('/')
      await settled(page)
      await expect(page.locator('.slideshow .slide').first()).toHaveCSS('opacity', '1')
    })

  test('slow photos wait in low light, then arrive', async ({ page }) => {
    await page.goto(`${DEV}/dev/components`)
    await page.waitForLoadState('networkidle')
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/photos/**', async (route) => {
      await held
      await route.continue()
    })
    await openReveal(page)
    await expect(page.locator('h1')).toHaveCSS('opacity', '1')
    await expect(page.locator(photos).first()).toHaveCSS('opacity', '0.22')
    release()
    expect(await allShown(page)).toBe(true)
  })

  test('a failed photo leaves the page whole', async ({ page }) => {
    await page.goto(`${DEV}/dev/components`)
    await page.waitForLoadState('networkidle')
    await page.route('**/photos/**', (route) => route.abort())
    await openReveal(page)
    await expect(page.locator('h1')).toBeVisible()
    expect(await allShown(page)).toBe(true)
  })
})
