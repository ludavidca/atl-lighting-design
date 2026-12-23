import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { committed, editor, fake, signIn } from './helpers'

const PHOTOS = ['bridge', 'hall'].map((name) => ({
  name: `${name}.jpg`,
  mimeType: 'image/jpeg',
  buffer: readFileSync(`app/assets/images/dev/${name}.jpg`),
}))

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

test('a refused publish can be dismissed or its changes discarded, and earlier versions still load', async ({
  page,
}) => {
  await editor('refused@example.com')
  await signIn(page, 'refused@example.com')
  await page.getByRole('link', { name: '亳都东巷老街' }).click()
  await page.getByLabel('地点（英文）').fill('Zhengzhou, Henan')
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('atl-editor-draft') ?? ''))
    .toContain('Zhengzhou')
  const refuse = () =>
    page.evaluate(() => {
      localStorage.setItem('atl-editor-publishing', JSON.stringify({ kind: 'invalid', errors: [] }))
    })
  const refused = page.getByText('发布没有成功：检查发现了问题。')

  await refuse()
  await page.goto('/admin/publish')
  await expect(refused).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('网站更新').first()).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await expect(refused).toBeHidden()
  await expect(page.getByRole('link', { name: '亳都东巷老街' })).toBeVisible()

  await refuse()
  await page.reload()
  await page.getByRole('button', { name: '放弃我的修改，载入最新内容' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '放弃修改' }).click()
  await expect(refused).toBeHidden()
  await expect(page.getByRole('link', { name: '亳都东巷老街' })).toBeHidden()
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
