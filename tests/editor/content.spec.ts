import { expect, test, type Page } from '@playwright/test'
import { committed, editor, fake, signIn } from './helpers'

const timezoneId = 'Asia/Shanghai'
test.use({ timezoneId })
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: timezoneId }).format()

async function publish(page: Page) {
  await page.getByRole('link', { name: /^发布/ }).click()
  await page.getByRole('button', { name: /发布修改到网站/ }).click()
  await expect(page.getByRole('heading', { name: '正在发布' })).toBeVisible({ timeout: 30_000 })
}

test('T014-1 a new article is dated today, shows first in the list and publishes', async ({
  page,
}) => {
  await editor('news@example.com')
  await signIn(page, 'news@example.com')

  await page.getByRole('link', { name: '新闻' }).click()
  await page.getByRole('button', { name: '写新闻' }).click()
  await expect(page.getByLabel('日期')).toHaveValue(today())
  await page.getByLabel('标题（中文）').fill('新办公室开幕')
  await page.getByLabel('标题（英文）').fill('New office opens')
  await page.getByLabel('标题（英文）').blur()
  await expect(page).toHaveURL(/\/admin\/news\/new-office-opens$/)
  await page.getByLabel('段落（中文）').fill('我们在杭州开设了新办公室。')
  await page.getByLabel('段落（英文）').fill('We opened a new office in Hangzhou.')

  await page.getByRole('link', { name: '新闻' }).first().click()
  await expect(page.locator('main .list .row').first()).toContainText('新办公室开幕')

  await publish(page)
  const article = (await committed('news/new-office-opens.json')) as {
    date: string
    title: { en: string }
  }
  expect(article).toMatchObject({ date: today(), title: { en: 'New office opens' } })
})

test('T014-5, T014-4 an earlier version previews; restoring warns about a newer publish, then puts the old version back', async ({
  page,
}) => {
  await editor('restore@example.com')
  await signIn(page, 'restore@example.com')
  await page.getByRole('link', { name: /发布/ }).click()
  const start = page.locator('.version').last()

  await start.getByRole('button', { name: '预览这个版本' }).click()
  await expect(page.getByText('预览：以前的版本')).toBeVisible()
  await expect(
    page.frameLocator('iframe[title="预览"]').getByRole('heading', { name: '案例' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '返回编辑' }).click()

  await start.getByRole('button', { name: '恢复到这个版本' }).click()
  await expect(page.getByRole('heading', { name: '把网站恢复到这个版本？' })).toBeVisible()
  await fake('edit-elsewhere', 'news/new-office-opens.json')
  await page.getByRole('button', { name: '恢复并发布' }).click()
  await expect(page.getByRole('heading', { name: '网站刚刚在别处发布过' })).toBeVisible({
    timeout: 30_000,
  })
  await page.getByRole('button', { name: '完成' }).click()

  await start.getByRole('button', { name: '恢复到这个版本' }).click()
  await page.getByRole('button', { name: '恢复并发布' }).click()
  await expect(page.getByRole('heading', { name: '正在发布' })).toBeVisible({ timeout: 30_000 })
  await expect
    .poll(async () => typeof (await fake('file', 'news/new-office-opens.json')), {
      timeout: 30_000,
    })
    .not.toBe('string')
})

test('T014-2, T014-3 moving an award to another year, and editing the footer and an office, publish together', async ({
  page,
}) => {
  await editor('pages@example.com')
  await signIn(page, 'pages@example.com')

  await page.getByRole('link', { name: '荣誉' }).click()
  await page.getByRole('link', { name: '照明大奖 · 室内照明设计' }).first().click()
  await page.getByRole('button', { name: '去掉照片' }).click()
  await page.getByRole('link', { name: '荣誉' }).first().click()
  await page.getByRole('link', { name: '室内照明设计二等奖' }).first().click()
  await page.getByLabel('年份').fill('2022')
  await page.getByLabel('年份').blur()

  await page.getByRole('link', { name: '联系' }).click()
  await page.getByLabel('页面底部文字（英文）').fill('© ATL Lighting Design 2027')
  await page.getByLabel('电话').nth(1).fill('+86 29 1234 5678')
  await page.getByLabel('招聘电话').clear()
  await page.getByLabel('招聘电话').pressSequentially('+86 21 5555 0000')
  await expect(page.getByLabel('招聘电话')).toHaveValue('+86 21 5555 0000')
  for (let photos = 3; photos > 0; photos--)
    await page.getByRole('button', { name: '去掉照片' }).first().click()

  await publish(page)
  await expect
    .poll(
      async () => ((await committed('pages/site.json')) as { footer: { en: string } }).footer.en,
      {
        timeout: 30_000,
      },
    )
    .toBe('© ATL Lighting Design 2027')
  const offices = (await committed('offices.json')) as { id: string; phone: string }[]
  expect(offices.find((office) => office.id === 'xian')?.phone).toBe('+86 29 1234 5678')
  const awards = (await committed('awards.json')) as { awards: { id: string; year: number }[] }
  expect(awards.awards.map(({ id, year }) => [id, year])).toEqual([
    ['ies-2023-fangxia', 2023],
    ['ies-2023-museum-and-hotel', 2023],
    ['cies-2014-guishui', 2022],
    ['darc-2022-fangxia', 2022],
  ])
})

test('a slide is picked from a project, and a removed one comes back with Undo', async ({
  page,
}) => {
  await editor('slides@example.com')
  await signIn(page, 'slides@example.com')
  await page.getByRole('link', { name: '首页' }).click()

  const slides = page.locator('#h-slides .listitem')
  await expect(slides.first()).toBeVisible()
  const before = await slides.count()
  await page.getByRole('button', { name: '添加照片' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('搜索案例').fill('放下')
  await dialog.getByRole('button', { name: '放下酒店' }).first().click()
  await expect(slides).toHaveCount(before + 1)
  await expect(slides.last()).toContainText('放下酒店')

  await slides.last().getByRole('button', { name: '删除' }).click()
  await expect(slides).toHaveCount(before)
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(slides).toHaveCount(before + 1)
  await expect(slides.last()).toContainText('放下酒店')
})
