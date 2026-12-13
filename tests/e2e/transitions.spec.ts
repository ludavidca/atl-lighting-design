import { expect, test, type Page } from '@playwright/test'
import { recordTransition } from './support/transitions'

const DEV = 'http://localhost:3100'
const still = { header: '.site > .site-header .logo' }
const photos = ['[data-reveal] img']
const DISSOLVE = 320
const REVEAL_ARRIVAL = { expectedMs: 600, slackMs: 450 }
const SLOW_PHOTO = 1200

async function warm(page: Page) {
  await page.goto(`${DEV}/dev/reveal`)
  await page.goto(`${DEV}/dev/components`)
  await page.waitForLoadState('networkidle')
}

const openReveal = (page: Page) => page.locator('.site-main a.link[href$="/dev/reveal"]').click()

test.describe('transition helper samples', () => {
  for (const [kind, colour] of [
    ['white', '#fff'],
    ['black', '#000'],
  ] as const) {
    test(`a ${kind} flash between two pages fails`, async ({ page }, testInfo) => {
      await page.setContent(`
        <style>
          body { margin: 0; height: 100vh; background: #555; }
          body.go { animation: flash 300ms steps(1) forwards; }
          @keyframes flash { 0% { background: ${colour}; } 100% { background: #5a5a5a; } }
        </style>`)
      const problems = await recordTransition(
        page,
        () => page.evaluate(() => document.body.classList.add('go')),
        { expectedMs: 300 },
        testInfo,
      )
      expect(problems).toContainEqual(
        expect.stringMatching(new RegExp(`^(${kind} flash|blank frame)`)),
      )
    })
  }
})

test.describe('page changes', () => {
  test('T003-3 a page change dissolves with the old or new page always showing', async ({
    page,
  }, testInfo) => {
    await warm(page)
    await page.locator('.site-main a.link').scrollIntoViewIfNeeded()
    const problems = await recordTransition(
      page,
      () => page.locator('.site-main a.link').click(),
      { ...REVEAL_ARRIVAL, still },
      testInfo,
    )
    await expect(page).toHaveURL(/dev\/reveal/)
    expect(problems).toEqual([])
  })

  test('going back to a page without a reveal takes the noted time', async ({ page }, testInfo) => {
    await warm(page)
    await openReveal(page)
    await expect(page).toHaveURL(/dev\/reveal/)
    await page.waitForTimeout(1600)
    await page.locator('.site-main a.link').scrollIntoViewIfNeeded()
    const problems = await recordTransition(
      page,
      () => page.locator('.site-main a.link').click(),
      { expectedMs: DISSOLVE, still },
      testInfo,
    )
    expect(problems).toEqual([])
  })

  test('the language switch dissolves and the header stays', async ({ page }, testInfo) => {
    await warm(page)
    const phone = page.viewportSize()!.width < 761
    if (phone) {
      await page.locator('.site > .site-header .burger').click()
      await page.waitForTimeout(600)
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
      { expectedMs: DISSOLVE, still: phone ? {} : still },
      testInfo,
    )
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
    expect(problems).toEqual([])
  })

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
      { ...REVEAL_ARRIVAL, still, tailMs: 1200 },
      testInfo,
    )
    await expect(page).toHaveURL(/dev\/reveal/)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect(problems).toEqual([])
  })

  test('Back during a page change returns cleanly', async ({ page }, testInfo) => {
    await warm(page)
    const link = page.locator('.site-main a.link')
    await link.scrollIntoViewIfNeeded()
    const problems = await recordTransition(
      page,
      async () => {
        await link.click()
        await page.waitForTimeout(100)
        await page.goBack()
      },
      { expectedMs: DISSOLVE + 100, still, tailMs: 1200 },
      testInfo,
    )
    await expect(page).toHaveURL(/dev\/components/)
    expect(problems).toEqual([])
  })

  test('with reduce motion a page change is instant', async ({ browser }, testInfo) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await warm(page)
    await openReveal(page)
    await expect(page).toHaveURL(/dev\/reveal/)
    await page.waitForLoadState('networkidle')
    await page.locator('.site-main a.link').scrollIntoViewIfNeeded()
    const problems = await recordTransition(
      page,
      () => page.locator('.site-main a.link').click(),
      { expectedMs: 0, still },
      testInfo,
    )
    expect(problems).toEqual([])
    await context.close()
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

  test('slow photos wait in low light, then arrive; empty slots stay dark until AppImage placeholders (ticket 5)', async ({
    page,
  }, testInfo) => {
    await warm(page)
    await page.route('**/*.jpg', async (route) => {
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
        still,
        photos,
        tailMs: 1200,
      },
      testInfo,
    )
    expect(problems.filter((p) => !p.startsWith('black flash'))).toEqual([])
  })

  test('a failed photo leaves the page whole', async ({ page }, testInfo) => {
    await warm(page)
    await page.route('**/*.jpg', (route) => route.abort())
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

test.describe('menu', () => {
  test('the phone menu opens and closes without a flash', async ({ page }, testInfo) => {
    test.skip(page.viewportSize()!.width > 760, 'phone only')
    await page.goto(`${DEV}/dev/components`)
    await page.waitForLoadState('networkidle')
    const burger = page.locator('.frame').first().locator('.burger')
    const opened = await recordTransition(page, () => burger.click(), { expectedMs: 320 }, testInfo)
    expect(opened).toEqual([])
    const closed = await recordTransition(
      page,
      () => page.locator('dialog[open] .close').click(),
      { expectedMs: 160 },
      testInfo,
    )
    expect(closed).toEqual([])
  })
})
