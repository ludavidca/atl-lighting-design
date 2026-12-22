import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const PROJECT_ID = 'demo-atl-lighting-design'
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`
const FAKE_GITHUB = `http://127.0.0.1:${process.env.FAKE_GITHUB_PORT ?? '9290'}`
const PHOTOS = ['bridge', 'hall'].map((name) => ({
  name: `${name}.jpg`,
  mimeType: 'image/jpeg',
  buffer: readFileSync(`app/assets/images/dev/${name}.jpg`),
}))

async function identity(path: string, body: object) {
  const response = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/${path}?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify(body),
  })
  return (await response.json()) as { localId?: string }
}

async function editor(email: string) {
  const { localId } = await identity('accounts:signUp', { email, password: 'emulator-password' })
  await identity(`projects/${PROJECT_ID}/accounts:update`, {
    localId,
    emailVerified: true,
    customAttributes: JSON.stringify({ editor: true }),
  })
}

async function signIn(page: Page, email: string) {
  await page.goto('/admin')
  await page.getByLabel('邮箱').fill(email)
  await page.getByRole('button', { name: '发送登录链接' }).click()
  await expect(page.getByRole('heading', { name: '去邮箱点开链接' })).toBeVisible()
  const { oobCodes } = (await (
    await fetch(`${AUTH}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)
  ).json()) as { oobCodes: { email: string; oobLink: string }[] }
  const link = oobCodes.filter((code) => code.email === email).at(-1)?.oobLink ?? ''
  await page.goto(link)
  await expect(page.getByRole('heading', { name: '案例' })).toBeVisible({ timeout: 30_000 })
}

const fake = async (control: string, path = ''): Promise<unknown> =>
  (await fetch(`${FAKE_GITHUB}/fake/${control}?path=${encodeURIComponent(path)}`)).json()

test('T013-6 signed out, /admin shows only sign-in; T013-10 a phone is asked to use a computer', async ({
  page,
  browser,
}) => {
  await page.goto('/admin')
  await expect(page.getByRole('button', { name: '发送登录链接' })).toBeVisible()
  await expect(page.getByText('请在这台电脑上打开邮件')).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)

  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await phone.goto('/admin?mode=signIn&oobCode=abc&apiKey=fake-api-key')
  await expect(phone.getByRole('heading', { name: '请用电脑打开' })).toBeVisible()
  await expect(phone.getByRole('button', { name: '发送登录链接' })).toHaveCount(0)
})

test('T013-1, T013-3, T013-4, T013-12 add a project with photos, survive a reload and a failed upload, and publish it as one commit', async ({
  page,
}) => {
  await editor('add@example.com')
  await signIn(page, 'add@example.com')

  await page.getByRole('button', { name: '添加案例' }).first().click()
  let failed = false
  await page.route(/\/o\?name=originals/, async (route) => {
    if (failed) return route.continue()
    failed = true
    return route.fulfill({ status: 403, body: 'refused' })
  })
  await page.locator('input[type=file]').setInputFiles(PHOTOS)
  await expect(page.getByText('上传失败')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.locator('.tile img')).toHaveCount(2, { timeout: 60_000 })

  await page.getByLabel('名称（中文）').fill('西湖茶馆')
  await page.getByLabel('名称（英文）').fill('West Lake Teahouse')
  await page.getByLabel('名称（英文）').blur()
  await expect(page).toHaveURL(/\/admin\/projects\/west-lake-teahouse$/)
  await page.getByLabel('地点（中文）').fill('中国杭州')
  await page.getByLabel('地点（英文）').fill('Hangzhou, China')
  await page.getByRole('button', { name: '设为封面' }).click()

  await page.reload()
  await expect(page.getByLabel('地点（英文）')).toHaveValue('Hangzhou, China', { timeout: 30_000 })

  await page.getByRole('link', { name: /发布/ }).click()
  await page.getByRole('button', { name: /发布修改到网站/ }).click()
  await expect(page.getByRole('heading', { name: '正在发布' })).toBeVisible({ timeout: 30_000 })

  const committed = async (path: string) => {
    await expect
      .poll(async () => typeof (await fake('file', path)), { timeout: 30_000 })
      .toBe('string')
    return JSON.parse((await fake('file', path)) as string) as unknown
  }
  const project = (await committed('projects/west-lake-teahouse.json')) as {
    images: { id: string }[]
    cover: { id: string }
    title: { cn: string }
  }
  expect(project.title.cn).toBe('西湖茶馆')
  expect(project.images).toHaveLength(2)
  expect(project.cover.id).toBe(project.images[1]?.id)
  const order = (await committed('order.json')) as Record<string, string[]>
  expect(order.none).toContain('west-lake-teahouse')

  await fake('build-failed')
  await expect(page.getByText('网站还是原来的样子，这次的修改还没上线')).toBeVisible({
    timeout: 30_000,
  })
})

test('T013-5 a change made elsewhere stops the publish and keeps the draft', async ({ page }) => {
  await editor('conflict@example.com')
  await signIn(page, 'conflict@example.com')
  await page.getByRole('link', { name: '亳都东巷老街' }).click()
  await page.getByLabel('地点（英文）').fill('Zhengzhou, Henan')
  await fake('edit-elsewhere', 'projects/bodu-east-lane.json')

  await page.getByRole('link', { name: /发布/ }).click()
  await page.getByRole('button', { name: /发布修改到网站/ }).click()

  await expect(page.getByText('有人在别处改过同一项内容')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('link', { name: '亳都东巷老街' })).toBeVisible()
})

test('help opens from sign-in, the sidebar and the offline banner, with the editor address and email', async ({
  page,
  context,
}) => {
  await page.goto('/admin')
  await page.getByRole('link', { name: '登录不了？' }).click()
  await expect(page.getByRole('heading', { name: '帮助' })).toBeVisible()
  await expect(page.getByText('用编辑器之前，先打开 VPN').first()).toBeVisible()
  await expect(page.getByRole('definition').first()).toHaveText(
    `${new URL(page.url()).origin}/admin`,
  )

  await editor('help@example.com')
  await signIn(page, 'help@example.com')
  await page.getByRole('navigation').getByRole('link', { name: '帮助' }).click()
  await expect(page.getByRole('heading', { name: '帮助' })).toBeVisible()
  await expect(page.getByRole('definition').last()).toHaveText('help@example.com')

  await context.setOffline(true)
  await expect(page.getByRole('status').getByRole('link', { name: '怎么办？' })).toHaveAttribute(
    'href',
    '/admin/help',
  )
  await context.setOffline(false)
})

test('the English help page prints one Chinese page without its buttons', async ({ page }) => {
  await page.goto('/admin/help')
  await page.getByRole('button', { name: 'English' }).click()
  const print = page.getByRole('button', { name: 'Print this page' })
  await expect(print).toBeVisible()

  await page.emulateMedia({ media: 'print' })
  await expect(print).toBeHidden()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('网站编辑：遇到问题怎么办')
  const pdf = (await page.pdf({ format: 'A4' })).toString('latin1')
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
})

test('the preview shows the draft in Chinese with the website labels', async ({ page }) => {
  await editor('preview@example.com')
  await signIn(page, 'preview@example.com')
  await page.getByRole('button', { name: '预览' }).click()
  const site = page.frameLocator('iframe[title="预览"]')
  await expect(site.getByRole('heading', { name: '案例' })).toBeVisible()
  await page.getByRole('button', { name: '返回编辑' }).click()

  await page.getByRole('link', { name: '亳都东巷老街' }).click()
  await page.getByRole('button', { name: '预览' }).click()
  await expect(site.getByText('地点', { exact: true })).toBeVisible()
})
