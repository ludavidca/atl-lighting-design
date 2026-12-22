import { expect, test, type Locator, type Page } from '@playwright/test'
import fixture from '../fixtures/gallery/photos.json' with { type: 'json' }
import { recordTransition } from './support/transitions'
import { DEV } from './support/servers'
import { box, viewportWidth } from './support/layout'

const GALLERY = `${DEV}/dev/gallery`
const FULL_SCREEN_SETTLES = 360
const main = (page: Page) => page.locator('.main')
const count = (page: Page) => main(page).locator('.bar .count')
const isPhone = (page: Page) => viewportWidth(page) <= 760

async function open(page: Page) {
  await page.goto(GALLERY)
  await page.waitForLoadState('networkidle')
}

async function swipe(page: Page, selector: string, dx: number) {
  const target = page.locator(selector)
  const area = await box(target)
  const y = area.y + area.height / 2
  const from = area.x + area.width / 2
  const touch = (x: number) => [{ identifier: 1, clientX: x, clientY: y }]
  await target.dispatchEvent('touchstart', { touches: touch(from), changedTouches: touch(from) })
  await target.dispatchEvent('touchend', { touches: [], changedTouches: touch(from + dx) })
}

function placeholderBox(shot: Locator) {
  return shot.evaluate((element) => {
    const frame = element.getBoundingClientRect()
    const img = element.querySelector('img')
    const drawn = img?.getBoundingClientRect()
    return {
      frame: { width: frame.width, height: frame.height },
      image: img ? getComputedStyle(img).backgroundImage : 'none',
      width: drawn?.width ?? 0,
      height: drawn?.height ?? 0,
    }
  })
}

test.describe('viewer', () => {
  test('T005-2 arrow keys and Escape work, and focus returns when full screen closes', async ({
    page,
  }) => {
    test.skip(isPhone(page), 'keyboard')
    await open(page)
    await main(page).locator('.frame').focus()
    await page.keyboard.press('ArrowRight')
    await expect(count(page)).toHaveText('2 / 6')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await expect(count(page)).toHaveText('6 / 6')

    const button = main(page).locator('.go-full')
    await button.click()
    const dialog = page.locator('dialog.full[open]')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(dialog.locator('.count')).toHaveText('1 / 6')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(button).toBeFocused()
    await expect(count(page)).toHaveText('1 / 6')
  })

  test(
    'T005-2 a swipe steps on the page and in full screen',
    { tag: '@phone' },
    async ({ page }) => {
      test.skip(!isPhone(page), 'touch')
      await open(page)
      await swipe(page, '.main .frame', -120)
      await expect(count(page)).toHaveText('2 / 6')
      await main(page).locator('.go-full').click()
      await swipe(page, 'dialog.full[open]', 120)
      await expect(page.locator('dialog.full .count')).toHaveText('1 / 6')
    },
  )

  test('T005-3 a single photo shows no arrows or thumbnails', async ({ page }) => {
    await open(page)
    const single = page.locator('.single .viewer')
    await expect(single.locator('.frame img')).toBeVisible()
    await expect(single.locator('.previous, .next, .thumbs, .strip')).toHaveCount(0)
    await single.locator('.go-full').click()
    await expect(page.locator('dialog.full[open] .arrow, dialog.full[open] .thumbs')).toHaveCount(0)
  })

  test('T005-4 portrait, very wide and very small photos are shown whole, never stretched', async ({
    page,
  }) => {
    await open(page)
    for (const [n, photo] of fixture.project.entries()) {
      await expect(count(page)).toHaveText(`${String(n + 1)} / 6`)
      const shot = main(page).locator('.shot.current img')
      await expect(shot).toHaveJSProperty('complete', true)
      const shown = await shot.evaluate((img: HTMLImageElement) => ({
        ratio: img.naturalWidth / img.naturalHeight,
        fit: getComputedStyle(img).objectFit,
        inside: (() => {
          const frame = img.closest('.frame')?.getBoundingClientRect()
          if (!frame) return false
          const box = img.getBoundingClientRect()
          return box.width <= frame.width + 1 && box.height <= frame.height + 1
        })(),
      }))
      expect(shown.fit).toBe('contain')
      expect(shown.inside).toBe(true)
      expect(shown.ratio).toBeCloseTo(photo.width / photo.height, 1)
      await main(page).locator('.next').click()
    }
  })

  test('T005-5 thumbnails come up near the bottom and are reachable by keyboard', async ({
    page,
    browserName,
  }) => {
    test.skip(isPhone(page), 'pointer and keyboard')
    await open(page)
    const thumbs = main(page).locator('.thumbs')
    const frame = await box(main(page).locator('.frame'))
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2)
    await expect(thumbs).toHaveCSS('opacity', '0')
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height - 10)
    await expect(thumbs).toHaveCSS('opacity', '1')
    await page.mouse.move(frame.x + frame.width / 2, frame.y + 20)
    await expect(thumbs).toHaveCSS('opacity', '0')

    await main(page).locator('.go-full').focus()
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
    for (let n = 0; n < 3; n++) await page.keyboard.press(tab)
    await expect(thumbs).toHaveCSS('opacity', '1')
    await page.keyboard.press('Enter')
    await expect(count(page)).toHaveText('3 / 6')
  })

  test(
    'T005-5 on a touch screen the Thumbnails button opens the row',
    { tag: '@phone' },
    async ({ page }) => {
      test.skip(!isPhone(page), 'touch')
      await open(page)
      const thumbs = main(page).locator('.thumbs button')
      await expect(thumbs.first()).toBeHidden()
      await main(page).locator('.strip').tap()
      await thumbs.nth(3).tap()
      await expect(count(page)).toHaveText('4 / 6')
    },
  )

  test('full screen opens and closes without a flash', async ({ page }, testInfo) => {
    await open(page)
    const opened = await recordTransition(
      page,
      () => main(page).locator('.go-full').click(),
      { expectedMs: FULL_SCREEN_SETTLES },
      testInfo,
    )
    expect(opened).toEqual([])
    const closed = await recordTransition(
      page,
      () => page.locator('dialog.full[open] .close').click(),
      { expectedMs: FULL_SCREEN_SETTLES },
      testInfo,
    )
    expect(closed).toEqual([])
  })
})

test.describe('loading', () => {
  test('T005-6 with photos held back, the page still comes, over its placeholders', async ({
    page,
  }) => {
    await page.goto(`${DEV}/dev/components`)
    await page.waitForLoadState('networkidle')
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/photos/**', async (route) => {
      await held
      await route.continue().catch(() => undefined)
    })
    await page.locator('a.gallery-link').click()
    await expect(page.locator('.gallery-page h1')).toBeVisible({ timeout: 10_000 })
    for (const [n, photo] of fixture.project.slice(0, 2).entries()) {
      if (n > 0) await main(page).locator('.next').click()
      const placed = await placeholderBox(main(page).locator('.shot.current'))
      expect(placed.image).toMatch(/data:image\/webp/)
      const ratio = photo.width / photo.height
      const width = Math.min(placed.frame.width, placed.frame.height * ratio)
      expect(placed.width).toBeCloseTo(width, 0)
      expect(placed.height).toBeCloseTo(width / ratio, 0)
    }
    release()
  })

  test('T005-7 a photo that fails to load leaves a usable page', async ({ page }) => {
    await page.route('**/photos/**', (route) => route.abort())
    await page.goto(GALLERY)
    await expect(main(page).locator('.shot.current')).toHaveClass(/failed/)
    await main(page).locator('.next').click()
    await expect(count(page)).toHaveText('2 / 6')
    await main(page).locator('.go-full').click()
    await expect(page.locator('dialog.full[open]')).toBeVisible()
  })

  test('T005-8 hovering a tile fetches the next photo before the click', async ({ page }) => {
    test.skip(isPhone(page), 'pointer')
    await open(page)
    const fetched: string[] = []
    page.on('request', (request) => fetched.push(request.url()))
    const tile = page.locator('.tile').first()
    await tile.scrollIntoViewIfNeeded()
    expect(fetched.filter((url) => url.includes('gallery-destination'))).toEqual([])
    await tile.hover()
    await expect.poll(() => fetched.some((url) => url.includes('gallery-destination'))).toBe(true)
  })

  test('T005-9 on a slow connection, scrolling steadily shows no unloaded photo', async ({
    page,
  }) => {
    await page.route('**/photos/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 300))
      await route.continue()
    })
    await page.goto(GALLERY)
    await page.waitForLoadState('load')
    const { top, bottom, stride } = await page.evaluate(() => ({
      top:
        (document.querySelector('.tiles')?.getBoundingClientRect().top ?? 0) +
        scrollY -
        innerHeight,
      bottom: document.documentElement.scrollHeight - innerHeight,
      stride: Math.round(innerHeight / 2),
    }))
    const unloaded: string[] = []
    for (let y = Math.max(0, top); y <= bottom; y += stride) {
      await page.evaluate((to) => {
        window.scrollTo({ top: to, behavior: 'instant' })
      }, y)
      await page.waitForTimeout(250)
      unloaded.push(
        ...(await page.evaluate(() =>
          [...document.querySelectorAll<HTMLImageElement>('.tile img')]
            .filter((img) => {
              const box = img.getBoundingClientRect()
              return box.top >= 0 && box.bottom <= innerHeight
            })
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => `${img.alt} at ${String(scrollY)}`),
        )),
      )
    }
    expect(unloaded).toEqual([])
  })
})
