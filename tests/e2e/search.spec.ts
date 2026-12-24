import { expect, test, type Page } from '@playwright/test'
import { find, OUT, recordMotion, settled, SOFT } from './support/motion'
import { DEV } from './support/servers'

async function openSearch(page: Page, path: string) {
  await page.goto(DEV + path)
  await page.waitForLoadState('networkidle')
  await page.locator('.search-button:visible').click()
  return page.getByRole('dialog')
}

test('T011-3 the index downloads only when search opens, and Escape gives focus back', async ({
  page,
}) => {
  const fetched: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/search/')) fetched.push(request.url())
  })
  await page.goto(`${DEV}/news`)
  await page.waitForLoadState('networkidle')
  expect(fetched).toEqual([])

  const layer = await openSearch(page, '/news')
  await expect(layer.getByRole('combobox')).toBeFocused()
  await expect(layer.getByRole('option', { name: 'Hospitality' })).toBeVisible()
  expect(fetched).toEqual([`${DEV}/search/en.json`])

  await page.keyboard.press('Escape')
  await expect(layer).toBeHidden()
  await expect(page.locator('.search-button:visible')).toBeFocused()
})

test('T011-1 T011-2 results open the project, the filtered list or the story', async ({ page }) => {
  let layer = await openSearch(page, '/')
  await layer.getByRole('combobox').fill('hosp')
  await expect(layer.locator('h2').first()).toHaveText('Category')
  await layer.getByRole('option', { name: /Hospitality.*See 1 project$/ }).click()
  await expect(page).toHaveURL(`${DEV}/projects?category=hospitality`)
  await expect(layer).toBeHidden()

  layer = await openSearch(page, '/')
  await layer.getByRole('combobox').fill('wuxi')
  await expect(layer.locator('.row b')).toHaveText([
    'Huishan Ancient Town, Phase I',
    'Fangxia Hotel',
  ])
  await layer.getByRole('combobox').press('ArrowDown')
  await layer.getByRole('combobox').press('ArrowDown')
  await layer.getByRole('combobox').press('Enter')
  await expect(page).toHaveURL(`${DEV}/projects/fangxia-hotel`)
})

test('T011-1 T011-3 Chinese search, hidden projects and nothing found', async ({ page }) => {
  const layer = await openSearch(page, '/cn/news')
  const box = layer.getByRole('combobox')
  await box.fill('放下')
  await expect(layer.locator('.row').first()).toHaveAttribute('href', '/cn/projects/fangxia-hotel')
  await box.fill('湖畔办公楼')
  await expect(layer.locator('.note')).toHaveText('没有找到与“湖畔办公楼”相关的内容。')
  await expect(layer.locator('.row')).toHaveCount(0)
  await box.fill('，。')
  await expect(layer.locator('.note')).toHaveCount(0)
  await expect(layer.getByRole('option', { name: '酒店餐饮' })).toBeVisible()
})

test('T011-3 keys: arrows name the chosen result, and Enter while composing Chinese does nothing', async ({
  page,
}) => {
  const layer = await openSearch(page, '/cn/news')
  const box = layer.getByRole('combobox')
  await box.fill('无锡')
  await expect(layer.getByRole('status')).toHaveText('2 条结果')
  await box.press('ArrowDown')
  const chosen = layer.getByRole('option', { selected: true })
  await expect(chosen).toHaveCount(1)
  await expect(box).toHaveAttribute(
    'aria-activedescendant',
    (await chosen.getAttribute('id')) ?? '',
  )

  for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
    await box.dispatchEvent('keydown', { key: 'Enter', ...composing })
  }
  await expect(page).toHaveURL(`${DEV}/cn/news`)
  await expect(layer).toBeVisible()
})

test('the photo beside the results shows a featured project, then the result last hovered or highlighted', async ({
  page,
}) => {
  const layer = await openSearch(page, '/news')
  const preview = layer.locator('.preview .cap:not([class*="leave"])')
  await expect(preview.locator('.kicker')).toHaveText('Featured project')
  await expect(layer.getByRole('link', { name: /^Open project: / })).toBeVisible()
  const box = layer.getByRole('combobox')
  await box.fill('wuxi')
  await expect(preview.locator('.title')).toHaveText('Huishan Ancient Town, Phase I')
  await expect(preview.locator('.kicker')).toHaveText('Top result')
  const fangxia = layer.locator('.row').nth(1)

  await fangxia.hover()
  await expect(preview.locator('.title')).toHaveText('Fangxia Hotel')
  await expect(preview.locator('.kicker')).toHaveCount(0)
  await box.press('ArrowDown')
  await expect(preview.locator('.title')).toHaveText('Huishan Ancient Town, Phase I')

  await fangxia.hover({ position: { x: 20, y: 10 } })
  await expect(preview.locator('.title')).toHaveText('Fangxia Hotel')
  await preview.locator('.open').hover()
  await expect(preview.locator('.title')).toHaveText('Fangxia Hotel')
  await box.press('Enter')
  await expect(page).toHaveURL(`${DEV}/projects/fangxia-hotel`)
})

test('the photo stays until the next one has loaded', async ({ page }) => {
  const layer = await openSearch(page, '/news')
  await layer.getByRole('combobox').fill('wuxi')
  const preview = layer.locator('.preview .cap:not([class*="leave"])')
  await expect(preview.locator('.title')).toHaveText('Huishan Ancient Town, Phase I')
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  await page.route('**/photos/**', async (route) => {
    await held
    await route.continue()
  })

  await layer.locator('.row').nth(1).hover()
  await page.waitForTimeout(500)
  await expect(preview.locator('.title')).toHaveText('Huishan Ancient Town, Phase I')
  release()
  await expect(preview.locator('.title')).toHaveText('Fangxia Hotel')
})

test('rows crossed on the way to the photo do not take it over', async ({ page }) => {
  const layer = await openSearch(page, '/news')
  await layer.getByRole('combobox').fill('china')
  const preview = layer.locator('.preview .cap:not([class*="leave"])')
  const first = layer.locator('.row').first()
  const name = (await first.locator('b').textContent()) ?? ''
  const href = (await first.getAttribute('href')) ?? ''
  await first.hover({ position: { x: 20, y: 10 } })
  await expect(layer.getByRole('option', { selected: true })).toHaveText(new RegExp(name))
  const to = await preview.locator('.open').boundingBox()
  if (!to) throw new Error('no Open project link')
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
  await page.waitForTimeout(300)
  await expect(preview.locator('.title')).toHaveText(name)
  await preview.locator('.open').click()
  await expect(page).toHaveURL(`${DEV}${href}`)
})

test(
  'on a phone the photo sits above the list, and the top result stays a visible option',
  { tag: '@phone' },
  async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) >= 1024, 'the photo sits beside the list here')
    const layer = await openSearch(page, '/news')
    const box = layer.getByRole('combobox')
    await box.fill('wuxi')
    const first = layer.getByRole('option').first()
    await expect(first).toContainText('Huishan Ancient Town, Phase I')
    await expect(first).toBeVisible()
    const photo = await layer.locator('.preview').boundingBox()
    const row = await first.boundingBox()
    expect(photo && row && photo.y + photo.height <= row.y).toBe(true)
    await box.press('ArrowDown')
    await expect(layer.getByRole('option', { selected: true })).toBeVisible()
  },
)

test('search rises into place as it opens and fades as it closes, and stays still under reduced motion', async ({
  page,
}) => {
  await page.goto(`${DEV}/news`)
  await page.waitForLoadState('networkidle')
  const layer = page.getByRole('dialog')
  const opening = await recordMotion(page, async () => {
    await page.locator('.search-button:visible').click()
    await expect(layer.locator('.preview')).toBeVisible()
  })
  expect(
    find(opening, 'search-layer', 'backgroundColor').map((m) => [m.duration, m.easing]),
  ).toEqual([[320, OUT]])
  expect(find(opening, 'div.bar', 'opacity').map((m) => [m.duration, m.easing])).toEqual([
    [640, OUT],
  ])
  const closing = await recordMotion(page, async () => {
    await page.keyboard.press('Escape')
    await expect(layer).toBeHidden()
  })
  expect(find(closing, 'search-layer', 'opacity').map((m) => [m.duration, m.easing])).toEqual([
    [160, SOFT],
  ])

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const still = await recordMotion(page, async () => {
    await page.locator('.search-button:visible').click()
    await expect(layer).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(layer).toBeHidden()
  })
  expect(still.filter((m) => /search-layer|bar|photos/.test(m.target))).toEqual([])
})

test('choosing a project carries its photo into the page, and the header fades in with it', async ({
  page,
}) => {
  const layer = await openSearch(page, '/news')
  await layer.getByRole('combobox').fill('fangxia')
  await expect(layer.locator('.row img')).toBeVisible()
  const list = await recordMotion(page, async () => {
    await layer.getByRole('combobox').press('Enter')
    await expect(page.locator('.viewer')).toBeVisible()
    await expect(layer).toBeHidden()
    await page.waitForFunction(() => !document.documentElement.matches('.vt-page'))
  })
  const fades = list.filter((m) => m.property === 'fade-in' && m.pseudo?.includes('-new('))
  expect(fades.map((m) => [m.pseudo, m.duration, m.easing])).toEqual(
    expect.arrayContaining([
      ['::view-transition-new(root)', 320, OUT],
      ['::view-transition-new(site-header)', 320, OUT],
    ]),
  )
  expect(list.some((m) => m.pseudo === '::view-transition-group(carry)')).toBe(true)
  await expect(page.locator('#main')).toBeFocused()
})

test('choosing a category fades the layer away with the page behind it', async ({ page }) => {
  const layer = await openSearch(page, '/news')
  await settled(page)
  const list = await recordMotion(page, async () => {
    await layer.getByRole('option', { name: 'Hospitality' }).click()
    await expect(page).toHaveURL(`${DEV}/projects?category=hospitality`)
    await expect(layer).toBeHidden()
  })
  expect(find(list, /search-layer/, 'opacity').map((m) => [m.duration, m.easing])).toEqual([
    [160, SOFT],
  ])
})

test('T011-3 choosing the page already open closes search', async ({ page }) => {
  const layer = await openSearch(page, '/projects/fangxia-hotel')
  await layer.getByRole('combobox').fill('fangxia')
  await layer.getByRole('option').first().click()
  await expect(layer).toBeHidden()
  await expect(page).toHaveURL(`${DEV}/projects/fangxia-hotel`)
})

test('T011-3 Back closes search first, and returns from a result to the page searched from', async ({
  page,
}) => {
  await page.goto(`${DEV}/projects`)
  let layer = await openSearch(page, '/news')
  await page.goBack()
  await expect(layer).toBeHidden()
  await expect(page).toHaveURL(`${DEV}/news`)

  for (const y of [400, 200]) {
    await page.evaluate(async (at) => {
      window.scrollTo(0, at)
      await new Promise((resolve) => setTimeout(resolve, 100))
    }, y)
  }
  const top = await page.evaluate(() => window.scrollY)
  await page.locator('.search-button:visible').press('Enter')
  layer = page.getByRole('dialog')
  await layer.getByRole('option', { name: 'Hospitality' }).click()
  await expect(page).toHaveURL(`${DEV}/projects?category=hospitality`)
  await expect(layer).toBeHidden()
  await settled(page)
  await page.goBack()
  await expect(page).toHaveURL(`${DEV}/news`)
  await expect(layer).toBeHidden()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(top)
  await page.locator('.search-button:visible').press('Enter')
  await page.keyboard.press('Escape')
  await expect(layer).toBeHidden()
  await page.goBack()
  await expect(page).toHaveURL(`${DEV}/projects`)
})

for (const [path, heading, lang, other] of [
  ['/no-such-page', 'Page not found', 'en', '/cn'],
  ['/cn/no-such-page', '找不到页面', 'zh-Hans', '/'],
]) {
  test(`T011-4 a missing page says so in its language (${path})`, async ({ page }) => {
    await page.route(DEV + path, (route) =>
      route.fulfill({ status: 404, path: 'node_modules/.cache/dev-site/public/404.html' }),
    )
    await page.goto(DEV + path)
    await expect(page.locator('h1')).toHaveText(heading)
    await expect(page).toHaveTitle(new RegExp(`^${heading} · `))
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.locator('.site-header .language-switch')).toHaveAttribute('href', other)
  })
}
