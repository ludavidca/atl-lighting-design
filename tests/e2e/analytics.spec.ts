import { expect, test, type Page } from '@playwright/test'
import { DEV } from './support/servers'

const UMAMI = 'https://gateway.umami.is/api/send'

interface Sent {
  payload: { name?: string; url: string; title: string; website: string; data?: { value: string } }
}

async function asVisitor(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false })
  })
}

test('T011-6 each event is sent once', async ({ page }, info) => {
  test.skip(
    info.project.name.endsWith('phone'),
    'the filter row and language link are desktop-only',
  )
  await asVisitor(page)
  const sent: Sent[] = []
  await page.route(UMAMI, async (route) => {
    sent.push(route.request().postDataJSON() as Sent)
    await route.fulfill({ status: 200, body: '{}' })
  })
  const events = () => sent.flatMap(({ payload }) => (payload.name ? [payload.name] : []))

  await page.goto(`${DEV}/projects`)
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0]?.payload).toMatchObject({ website: 'e2e-site', url: '/projects' })

  await page.locator('.category-filter .row a', { hasText: 'Hospitality' }).click()
  await expect.poll(events).toEqual(['filter'])
  await page.locator('a.tile').first().click()
  await expect.poll(events).toEqual(['filter', 'project-open'])
  await page.locator('.site-header .language-switch').click()
  await expect.poll(events).toEqual(['filter', 'project-open', 'language-switch'])

  await page.goto(`${DEV}/contact`)
  await page
    .locator('a[href^="mailto:"]')
    .first()
    .evaluate((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault()
      })
    })
  await page.locator('a[href^="mailto:"]').first().click()
  await expect.poll(events).toEqual(['filter', 'project-open', 'language-switch', 'email'])
})

test('T011-6 a page opened from a link counts once, with its address and title', async ({
  page,
}) => {
  await asVisitor(page)
  const views: string[][] = []
  await page.route(UMAMI, async (route) => {
    const { payload } = route.request().postDataJSON() as Sent
    views.push([payload.name ?? 'view', payload.url, payload.title])
    await route.fulfill({ status: 200, body: '{}' })
  })
  const list = 'Projects · ATL Lighting Design'
  await page.goto(`${DEV}/projects?category=hospitality`)
  await page.waitForLoadState('networkidle')
  expect(views).toEqual([['view', '/projects?category=hospitality', list]])

  await page.locator('a.tile').first().click()
  const hotel = `Fangxia Hotel · ${list}`
  await expect
    .poll(() => views.slice(1))
    .toEqual([
      ['view', '/projects/fangxia-hotel', hotel],
      ['project-open', '/projects/fangxia-hotel', hotel],
    ])

  const chinese = '放下酒店 · 案例 · 上海艾特照明设计'
  await page.locator('.site-header .language-switch').click()
  await expect
    .poll(() => views.slice(3))
    .toEqual([
      ['view', '/cn/projects/fangxia-hotel', chinese],
      ['language-switch', '/cn/projects/fangxia-hotel', chinese],
    ])
})

test('T011-6 the site works with no errors when Umami is blocked, and the editor sends nothing', async ({
  page,
}) => {
  await asVisitor(page)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  let requests = 0
  await page.route(UMAMI, async (route) => {
    requests++
    await route.abort('blockedbyclient')
  })

  await page.goto(`${DEV}/projects`)
  await expect.poll(() => requests).toBe(1)
  await page.locator('a.tile').first().click()
  await expect(page).toHaveURL(/\/projects\/[a-z-]+$/)
  await expect.poll(() => requests).toBe(3)
  expect(errors).toEqual([])

  requests = 0
  await page.goto(`${DEV}/admin`)
  await page.waitForLoadState('networkidle')
  expect(requests).toBe(0)
})
