import { expect, test, type Locator, type Page } from '@playwright/test'
import fixture from '../fixtures/gallery/photos.json' with { type: 'json' }
import { DEV } from './support/servers'
import { box, viewportWidth } from './support/layout'
import { find, OUT, recordMotion, settled, SOFT, type Motion } from './support/motion'

const GALLERY = `${DEV}/dev/gallery`
const main = (page: Page) => page.locator('.main')
const count = (page: Page) => main(page).locator('.bar .count')
const isPhone = (page: Page) => viewportWidth(page) <= 760

async function open(page: Page) {
  await page.goto(GALLERY)
  await page.waitForLoadState('networkidle')
}

const opacity = (list: Motion[], target: RegExp | string) =>
  find(list, target, 'opacity').map((m) => [m.duration, m.delay, m.easing, m.from, m.to])
const viewTransition = (list: Motion[]) =>
  list
    .filter((m) => /^::view-transition-(group\(carry|old\(root|new\(root)\)$/.test(m.pseudo ?? ''))
    .map((m) => [m.pseudo, m.property, m.duration, m.delay, m.easing])
const together = (list: Motion[]) => {
  const starts = list.map((m) => m.start)
  expect(Math.max(...starts) - Math.min(...starts)).toBeLessThanOrEqual(40)
}
const carried = (page: Page) =>
  page.waitForFunction(() => !document.documentElement.matches('.vt-open, .vt-close'))
const sinceWatching = (page: Page) =>
  page.evaluate(() => performance.now() - (window.__motion?.origin ?? 0))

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
})

test.describe('viewer motion', () => {
  test('stepping crossfades the two photos in 320ms and moves the lit thumbnail with them', async ({
    page,
  }) => {
    await open(page)
    const list = await recordMotion(page, async () => {
      await main(page).locator('.next').click()
      await expect(count(page)).toHaveText('2 / 6')
    })
    const shots = find(list, '.shot', 'opacity')
    expect(opacity(shots, '.shot')).toEqual(
      expect.arrayContaining([
        [320, 0, SOFT, '1', '0'],
        [320, 0, SOFT, '0', '1'],
      ]),
    )
    expect(shots).toHaveLength(2)
    together(shots)
    expect(opacity(list, /^button/)).toEqual(
      expect.arrayContaining([
        [320, 0, SOFT, '1', '0.6'],
        [320, 0, SOFT, '0.6', '1'],
      ]),
    )
    expect(opacity(list, /^button/)).toHaveLength(2)
  })

  test('the thumbnail row fades up near the bottom, away 300ms after the pointer leaves, and a picked thumbnail lights in 160ms', async ({
    page,
  }) => {
    await open(page)
    const frame = await box(main(page).locator('.frame'))
    const x = frame.x + frame.width / 2
    await page.mouse.move(x, frame.y + frame.height / 2)
    await settled(page)
    const shown = await recordMotion(page, async () => {
      await page.mouse.move(x, frame.y + frame.height - 10)
      await expect(main(page)).toHaveAttribute('data-near', 'true')
    })
    expect(opacity(shown, 'div.thumbs')).toEqual([[240, 0, SOFT, '0', '1']])

    const thumb = main(page).locator('.thumbs button').nth(3)
    expect(await recordMotion(page, () => thumb.hover())).toEqual([])
    const picked = await recordMotion(page, async () => {
      await thumb.click()
      await expect(count(page)).toHaveText('4 / 6')
    })
    expect(opacity(picked, /^button/)).toEqual(
      expect.arrayContaining([
        [160, 0, SOFT, '0.6', '1'],
        [320, 0, SOFT, '1', '0.6'],
      ]),
    )
    expect(opacity(picked, /^button/)).toHaveLength(2)

    let left = 0
    const hidden = await recordMotion(page, async () => {
      await page.mouse.move(x, frame.y + 20)
      left = await sinceWatching(page)
      await expect(main(page)).not.toHaveAttribute('data-near', 'true')
    })
    expect(opacity(hidden, 'div.thumbs')).toEqual([[240, 0, SOFT, '1', '0']])
    expect(
      Math.abs(find(hidden, 'div.thumbs', 'opacity')[0].start - left - 300),
    ).toBeLessThanOrEqual(40)
  })

  test('full screen opens and closes by carrying the photo for 640ms while the page fades for 320ms', async ({
    page,
  }) => {
    await open(page)
    const opened = await recordMotion(page, async () => {
      await main(page).locator('.go-full').click()
      await expect(page.locator('dialog.full[open]')).toBeVisible()
      await carried(page)
    })
    expect(viewTransition(opened)).toEqual(
      expect.arrayContaining([
        ['::view-transition-group(carry)', '-ua-view-transition-group-anim-carry', 640, 0, OUT],
        ['::view-transition-new(root)', 'fade-in', 320, 0, OUT],
      ]),
    )
    expect(viewTransition(opened)).toHaveLength(2)
    together(opened.filter((m) => m.pseudo))

    const closed = await recordMotion(page, async () => {
      await page.locator('dialog.full[open] .close').click()
      await expect(page.locator('dialog.full')).toHaveCount(0)
      await carried(page)
    })
    expect(viewTransition(closed)).toEqual(
      expect.arrayContaining([
        ['::view-transition-group(carry)', '-ua-view-transition-group-anim-carry', 640, 0, OUT],
        ['::view-transition-old(root)', 'fade-out', 320, 0, SOFT],
      ]),
    )
    expect(viewTransition(closed)).toHaveLength(2)
    together(closed.filter((m) => m.pseudo))
  })

  test(
    'Back closes full screen with the same carry and stays on the page',
    { tag: '@phone' },
    async ({ page }) => {
      await page.goto(`${DEV}/`)
      await open(page)
      const url = page.url()
      await main(page).locator('.go-full').click()
      await expect(page.locator('dialog.full[open]')).toBeVisible()
      await carried(page)
      const closed = await recordMotion(page, async () => {
        await page.goBack()
        await expect(page.locator('dialog.full')).toHaveCount(0)
        await carried(page)
      })
      expect(page.url()).toBe(url)
      expect(viewTransition(closed)).toEqual(
        expect.arrayContaining([
          ['::view-transition-group(carry)', '-ua-view-transition-group-anim-carry', 640, 0, OUT],
          ['::view-transition-old(root)', 'fade-out', 320, 0, SOFT],
        ]),
      )
      await page.goBack()
      await expect(page).not.toHaveURL(url)
    },
  )

  test('after a reload in full screen, one Back leaves the page', async ({ page }) => {
    await page.goto(`${DEV}/projects`)
    const before = page.url()
    await open(page)
    await main(page).locator('.go-full').click()
    await expect(page.locator('dialog.full[open]')).toBeVisible()
    await page.reload()
    await expect(page.locator('dialog.full')).toHaveCount(0)
    await page.waitForFunction(
      () => !(history.state as { fullScreen?: boolean } | null)?.fullScreen,
    )
    await page.goBack()
    await expect(page).toHaveURL(before)
  })

  test('in full screen the next photo dissolves through added light in 320ms and thumbnails answer in 160ms', async ({
    page,
  }) => {
    await open(page)
    await main(page).locator('.go-full').click()
    const dialog = page.locator('dialog.full[open]')
    await expect(dialog).toBeVisible()
    await carried(page)
    await settled(page)

    let blend: string[] = []
    const list = await recordMotion(page, async () => {
      await dialog.locator('.next').click()
      blend = await dialog
        .locator('.stage')
        .evaluate((stage) =>
          [...stage.querySelectorAll('.shot')]
            .filter((shot) => shot.getAnimations().length > 0)
            .map((shot) => getComputedStyle(shot).mixBlendMode),
        )
      await expect(dialog.locator('.count')).toHaveText('2 / 6')
    })
    expect(blend).toEqual(['plus-lighter', 'plus-lighter'])
    const shots = find(list, '.shot', 'opacity')
    expect(opacity(shots, '.shot')).toEqual(
      expect.arrayContaining([
        [320, 0, SOFT, '1', '0'],
        [320, 0, SOFT, '0', '1'],
      ]),
    )
    expect(shots.every((m) => m.duration === 320 && m.easing === SOFT)).toBe(true)
    together(shots)
    expect(opacity(list, /^button/)).toEqual(
      expect.arrayContaining([
        [160, 0, SOFT, '1', '0.6'],
        [160, 0, SOFT, '0.6', '1'],
      ]),
    )

    const area = await box(dialog)
    await page.mouse.move(area.x + 20, area.y + area.height - 30)
    await expect(dialog).toHaveAttribute('data-near', 'true')
    await settled(page)
    const hovered = await recordMotion(page, () => dialog.locator('.thumbs button').nth(4).hover())
    expect(opacity(hovered, /^button/)).toEqual([[160, 0, SOFT, '0.6', '0.85']])
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the viewer and full screen change without any animation', async ({ page }) => {
    await open(page)
    expect(
      await recordMotion(page, async () => {
        await main(page).locator('.next').click()
        await expect(count(page)).toHaveText('2 / 6')
      }),
    ).toEqual([])
    expect(
      await recordMotion(page, async () => {
        await main(page).locator('.go-full').click()
        await expect(page.locator('dialog.full[open]')).toBeVisible()
      }),
    ).toEqual([])
    expect(
      await recordMotion(page, async () => {
        await page.locator('dialog.full[open] .close').click()
        await expect(page.locator('dialog.full')).toHaveCount(0)
      }),
    ).toEqual([])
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
      await page.waitForFunction(
        (ahead) =>
          [...document.querySelectorAll<HTMLImageElement>('.tile img')]
            .filter((img) => {
              const box = img.getBoundingClientRect()
              return box.bottom > 0 && box.top < innerHeight + ahead
            })
            .every((img) => img.complete && img.naturalWidth > 0),
        stride,
      )
    }
    expect(unloaded).toEqual([])
  })
})
