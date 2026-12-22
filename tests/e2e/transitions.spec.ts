import { expect, test, type Page } from '@playwright/test'
import { viewportWidth } from './support/layout'
import { recordTransition } from './support/transitions'
import { DEV } from './support/servers'

const still = { header: '.site > .site-header .logo' }
const photos = ['[data-reveal] img']
const firstPhoto = ['[data-reveal]:first-child img']
const PAGE_CHANGE = 540
const REVEAL_ARRIVAL = { expectedMs: 600, slackMs: 450, throughDark: true }
const SLOW_PHOTO = 1200
const SCRIPTS_NEVER_COME = 3000

async function warm(page: Page) {
  await page.goto(`${DEV}/dev/reveal`)
  await page.goto(`${DEV}/dev/components`)
  await page.waitForLoadState('networkidle')
}

const openReveal = (page: Page) => page.locator('.site-main a.link[href$="/dev/reveal"]').click()

test.describe('page changes', () => {
  test('T003-3 a page change and the way back fade out and in through the background, the header staying', async ({
    page,
  }, testInfo) => {
    await warm(page)
    const link = page.locator('.site-main a.link')
    await link.scrollIntoViewIfNeeded()
    const there = await recordTransition(
      page,
      () => link.click(),
      { ...REVEAL_ARRIVAL, still },
      testInfo,
    )
    await expect(page).toHaveURL(/dev\/reveal/)
    expect(there).toEqual([])
    await page.waitForFunction(() => [...document.images].every((image) => image.complete))
    await link.scrollIntoViewIfNeeded()
    const back = await recordTransition(
      page,
      () => link.click(),
      { expectedMs: PAGE_CHANGE, still, throughDark: true },
      testInfo,
    )
    await expect(page).toHaveURL(/dev\/components/)
    expect(back).toEqual([])
  })

  test(
    'the language switch fades the words out and in, and the header stays',
    { tag: '@phone' },
    async ({ page }, testInfo) => {
      await warm(page)
      const phone = viewportWidth(page) < 761
      if (phone) {
        await page.locator('.site > .site-header .burger').click()
        await expect(page.locator('dialog[open]')).toBeVisible()
      }
      const problems = await recordTransition(
        page,
        () =>
          page
            .locator(
              phone ? 'dialog[open] .language-switch' : '.site > .site-header .language-switch',
            )
            .first()
            .click(),
        { expectedMs: PAGE_CHANGE, still: phone ? {} : still, throughDark: true },
        testInfo,
      )
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
      expect(problems).toEqual([])
    },
  )

  test('two quick clicks end on the page asked for, without a flash', async ({
    page,
  }, testInfo) => {
    await warm(page)
    const link = page.locator('.site-main a.link')
    await link.scrollIntoViewIfNeeded()
    const problems = await recordTransition(
      page,
      async () => {
        await link.evaluate((a: HTMLAnchorElement) => {
          a.click()
          a.click()
        })
      },
      { ...REVEAL_ARRIVAL, still, tailMs: 1200, timed: false },
      testInfo,
    )
    await expect(page).toHaveURL(/dev\/reveal/)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect(problems).toEqual([])
  })

  test('Back during a page change returns cleanly', async ({ page }, testInfo) => {
    await warm(page)
    const link = page.locator('.site-main a.link')
    await link.hover()
    const problems = await recordTransition(
      page,
      async () => {
        await link.click()
        await expect(page).toHaveURL(/dev\/reveal/)
        await page.goBack()
      },
      {
        expectedMs: PAGE_CHANGE,
        still,
        tailMs: 1200,
        timed: false,
        throughAnotherPage: true,
        throughDark: true,
      },
      testInfo,
    )
    await expect(page).toHaveURL(/dev\/components/)
    expect(problems).toEqual([])
  })
})

test.describe('loading', () => {
  test('first load comes up without a flash and photos arrive', async ({ page }, testInfo) => {
    await page.setContent('<body style="margin:0;background:#0b0b0d">')
    const problems = await recordTransition(
      page,
      () => page.goto(`${DEV}/dev/reveal`),
      { expectedMs: 1200, photos, tailMs: 1500 },
      testInfo,
    )
    expect(problems).toEqual([])
  })

  for (const path of ['/dev/reveal', '/news'])
    test(`before any script runs ${path} paints in low light, and lifts by itself if scripts never come`, async ({
      page,
    }, testInfo) => {
      await page.route('**/_nuxt/*.js', (route) => route.abort())
      await page.goto(`${DEV}${path}`)
      await page.waitForFunction(
        (selector) => document.querySelector<HTMLImageElement>(selector)?.complete,
        firstPhoto[0],
      )
      await page.setContent('<body style="margin:0;background:#0b0b0d">')
      const problems = await recordTransition(
        page,
        () => page.goto(`${DEV}${path}`),
        {
          expectedMs: SCRIPTS_NEVER_COME,
          photos: firstPhoto,
          tailMs: 1000,
          timed: false,
          startsInLowLight: true,
        },
        testInfo,
      )
      expect(problems).toEqual([])
    })

  test('slow photos wait in low light over their placeholders, then arrive', async ({
    page,
  }, testInfo) => {
    await warm(page)
    await page.route('**/photos/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, SLOW_PHOTO))
      await route.continue()
    })
    await page.locator('.site-main a.link').scrollIntoViewIfNeeded()
    const problems = await recordTransition(
      page,
      () => openReveal(page),
      {
        expectedMs: SLOW_PHOTO + REVEAL_ARRIVAL.expectedMs,
        slackMs: SLOW_PHOTO,
        throughDark: true,
        still,
        photos,
        tailMs: 1200,
      },
      testInfo,
    )
    expect(problems).toEqual([])
  })

  test('a failed photo leaves the page whole', async ({ page }, testInfo) => {
    await warm(page)
    await page.route('**/photos/**', (route) => route.abort())
    await page.locator('.site-main a.link').scrollIntoViewIfNeeded()
    const problems = await recordTransition(
      page,
      () => openReveal(page),
      { ...REVEAL_ARRIVAL, still, tailMs: 1200 },
      testInfo,
    )
    await expect(page.locator('h1')).toBeVisible()
    expect(problems).toEqual([])
  })
})
