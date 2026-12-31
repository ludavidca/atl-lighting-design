import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import sharp from 'sharp'
import { committed, editor, fake, linkFor, signIn } from './helpers'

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

test('opening the sign-in link never shows the email form on the way into the editor', async ({
  page,
}) => {
  await editor(own('linkflash'))
  await page.goto('/admin')
  await page.getByLabel('邮箱').fill(own('linkflash'))
  await page.getByRole('button', { name: '发送登录链接' }).click()
  await expect(page.getByRole('heading', { name: '去邮箱点开链接' })).toBeVisible()
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.getElementById('sign-in-email')) document.documentElement.dataset.sawForm = '1'
    }).observe(document, { childList: true, subtree: true })
  })
  await page.goto(await linkFor(own('linkflash')))
  await expect(page.getByRole('heading', { name: '案例' })).toBeVisible({ timeout: 30_000 })
  expect(await page.locator('html').getAttribute('data-saw-form')).toBeNull()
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

test('while the build status cannot be checked, the publish page says so and can still publish and restore', async ({
  page,
}) => {
  await editor('unchecked@example.com')
  await signIn(page, 'unchecked@example.com')
  await page.route('**/publishStatus', (route) => route.abort())
  await page.goto('/admin/projects/fangxia-hotel')
  await page.getByLabel('地点（英文）').fill('Shanghai')
  await page.getByLabel('地点（英文）').blur()
  await page.evaluate(() => {
    localStorage.setItem(
      'atl-editor-publishing',
      JSON.stringify({ kind: 'unchecked', commit: 'a'.repeat(64) }),
    )
  })
  await page.goto('/admin/publish')
  await expect(
    page.getByText('已经发布，但编辑器暂时查不到网站有没有更新，会继续查。'),
  ).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: /发布修改到网站/ })).toBeVisible()
  await expect(page.getByText('以前的版本').first()).toBeVisible()
})

const inside = async (inner: Locator, outer: Locator) => {
  const [a, b] = await Promise.all([inner.boundingBox(), outer.boundingBox()])
  if (!a || !b) return false
  return (
    a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height
  )
}

const own = (name: string) => {
  const { project, repeatEachIndex } = test.info()
  return `${name}-${project.name}-${String(repeatEachIndex)}@example.com`
}

async function settled(page: Page, locator: Locator) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  )
  await expect
    .poll(async () => {
      const before = await locator.boundingBox()
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
      const after = await locator.boundingBox()
      return before && after
        ? Math.abs(before.x - after.x) +
            Math.abs(before.y - after.y) +
            Math.abs(before.width - after.width)
        : 99
    })
    .toBeLessThan(0.5)
}

test(
  'a tall photo stays inside the viewer, and turning it keeps the whole photo in the crop',
  { tag: '@webkit' },
  async ({ page }) => {
    const email = own('tall')
    await editor(email)
    await signIn(page, email)
    await page.getByRole('button', { name: '添加案例' }).first().click()
    const tall = await sharp('app/assets/images/dev/bridge.jpg')
      .extract({ left: 470, top: 0, width: 267, height: 801 })
      .jpeg()
      .toBuffer()
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'tall.jpg', mimeType: 'image/jpeg', buffer: tall })
    await expect(page.locator('.tile img')).toHaveCount(1, { timeout: 60_000 })

    await page.locator('.tile .shot').click()
    const frame = page.locator('.sheet-photo')
    await expect(frame.locator('img')).toHaveJSProperty('complete', true)
    expect(await inside(frame.locator('img'), frame)).toBe(true)

    const box = page.locator('.cropsel')
    const photo = page.locator('.cropphoto')
    const crop = page.getByRole('button', { name: '裁剪', exact: true })

    await crop.click()
    await page.getByRole('button', { name: '向右转' }).click()
    const wholeAndTurned = async () => {
      await expect(async () => {
        const [a, b] = await Promise.all([box.boundingBox(), photo.boundingBox()])
        expect(a && b && Math.abs(a.width - b.width) + Math.abs(a.height - b.height)).toBeLessThan(
          2,
        )
        expect(b && b.width > b.height).toBe(true)
      }).toPass()
      expect(await inside(photo, page.locator('.cropstage'))).toBe(true)
    }
    await wholeAndTurned()
    await page.getByRole('button', { name: '完成' }).click()
    await crop.click()
    await wholeAndTurned()
  },
)

test(
  'resizing the window while cropping keeps a drawn crop and a turned 3:2 crop',
  { tag: '@webkit' },
  async ({ page }) => {
    const email = own('resize')
    await editor(email)
    await signIn(page, email)
    await page.getByRole('button', { name: '添加案例' }).first().click()
    await page.locator('input[type=file]').setInputFiles(PHOTOS[0] ?? [])
    await expect(page.locator('.tile img')).toHaveCount(1, { timeout: 60_000 })
    await page.locator('.tile .shot').click()
    const box = page.locator('.cropsel')
    const crop = page.getByRole('button', { name: '裁剪', exact: true })
    const saved = async () => {
      await page.getByRole('button', { name: '完成' }).click()
      await expect(box).toHaveCount(0, { timeout: 60_000 })
      return page.evaluate(() => {
        dispatchEvent(new Event('pagehide'))
        return (localStorage.getItem('atl-editor-draft') ?? '').match(/"crop":\{[^}]*\}/g)
      })
    }
    const laidOut = () =>
      expect
        .poll(async () => {
          const [frame, room] = await Promise.all([
            page.locator('.cropphoto').boundingBox(),
            page.locator('.cropstage').boundingBox(),
          ])
          return frame && room
            ? Math.min(Math.abs(frame.width - room.width), Math.abs(frame.height - room.height))
            : 99
        })
        .toBeLessThan(1)
    const resizedAndBack = async () => {
      await crop.click()
      await expect(box).toBeVisible()
      for (const size of [
        { width: 1100, height: 600 },
        { width: 1440, height: 900 },
      ]) {
        await page.setViewportSize(size)
        await laidOut()
        await settled(page, page.locator('.cropphoto'))
      }
      return saved()
    }

    await crop.click()
    await expect(box).toBeVisible()
    await laidOut()
    const corner = page.locator('.cropsel [data-edge="se"]')
    const start = await above(page, corner)
    const handle = await corner.boundingBox()
    if (!handle) throw new Error('no crop handle')
    await page.mouse.move(handle.x + 6, handle.y + 6)
    await page.mouse.down()
    await page.mouse.move(handle.x - 84, handle.y - 134, { steps: 5 })
    await page.mouse.up()
    expect(Math.abs((await above(page, corner)) - (start - 140))).toBeLessThan(2)
    const drawn = await saved()
    expect(drawn?.length).toBeGreaterThan(0)
    expect(await resizedAndBack()).toEqual(drawn)

    await crop.click()
    await page.getByRole('button', { name: '恢复原图' }).click()
    await page.getByRole('button', { name: '3:2' }).click()
    await page.getByRole('button', { name: '向右转' }).click()
    const turned = await saved()
    expect(turned).not.toEqual(drawn)
    expect(await resizedAndBack()).toEqual(turned)
  },
)

async function openCrop(page: Page, email: string) {
  await editor(email)
  await signIn(page, email)
  await page.getByRole('button', { name: '添加案例' }).first().click()
  await page.locator('input[type=file]').setInputFiles(PHOTOS[0] ?? [])
  await expect(page.locator('.tile img')).toHaveCount(1, { timeout: 60_000 })
  await page.locator('.tile .shot').click()
  await page.getByRole('button', { name: '裁剪', exact: true }).click()
  const photo = page.locator('.cropphoto')
  await expect(page.locator('.cropsel')).toBeVisible()
  await settled(page, photo)
  const fit = await photo.boundingBox()
  if (!fit) throw new Error('no photo')
  const savedCrop = async () => {
    await page.getByRole('button', { name: '完成' }).click()
    await expect(photo).toHaveCount(0, { timeout: 60_000 })
    return page.evaluate(() => {
      dispatchEvent(new Event('pagehide'))
      const found = (localStorage.getItem('atl-editor-draft') ?? '').match(/"crop":(\{[^}]*\})/)
      return found?.[1] && (JSON.parse(found[1]) as Record<'x' | 'y' | 'width' | 'height', number>)
    })
  }
  const dragBy = async (from: { x: number; y: number }, x: number, y: number) => {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + x, from.y + y, { steps: 5 })
    await page.mouse.up()
  }
  return { photo, fit, savedCrop, dragBy }
}

async function marginIsGrey(page: Page) {
  const shot = await page.locator('.cropbox').screenshot()
  const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true })
  const inset = Math.round(info.width * 0.004) + 2
  const points = [
    [inset, info.height / 2],
    [info.width - 1 - inset, info.height / 2],
    [info.width / 2, inset],
    [info.width / 2, info.height - 1 - inset],
  ]
  return points.every(([x = 0, y = 0]) => {
    const at = (Math.round(y) * info.width + Math.round(x)) * info.channels
    return [0, 1, 2].every((c) => Math.abs((data[at + c] ?? 0) - 0x6b) <= 3)
  })
}

async function above(page: Page, handle: Locator) {
  const photo = page.locator('.cropphoto')
  await settled(page, photo)
  const [mark, whole] = await Promise.all([handle.boundingBox(), photo.boundingBox()])
  if (!mark || !whole) throw new Error('no crop handle')
  return mark.y - whole.y
}

const middle = (box: { x: number; y: number; width: number; height: number }) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
})

test(
  'zooming in and dragging the photo moves only the view, never the crop',
  { tag: '@webkit' },
  async ({ page }) => {
    const { photo, fit, savedCrop, dragBy } = await openCrop(page, own('pan'))
    const corner = await page.locator('.cropsel [data-edge="se"]').boundingBox()
    if (!corner) throw new Error('no crop handle')
    await dragBy(middle(corner), -120, -90)
    const drawn = await savedCrop()
    expect(drawn).toBeTruthy()

    await page.getByRole('button', { name: '裁剪', exact: true }).click()
    await page.mouse.move(fit.x + fit.width / 2, fit.y + fit.height / 2)
    await page.mouse.wheel(0, -300)
    await page.getByRole('button', { name: '放大' }).click()
    const zoomed = await photo.boundingBox()
    if (!zoomed) throw new Error('no photo')
    expect(zoomed.width).toBeGreaterThan(fit.width * 1.4)
    expect(await marginIsGrey(page)).toBe(true)
    await dragBy(middle(fit), 80, 60)
    await expect.poll(async () => (await photo.boundingBox())?.x).toBeGreaterThan(zoomed.x + 40)
    expect(await marginIsGrey(page)).toBe(true)
    const panned = await photo.boundingBox()
    await page.locator('.cropbox').focus()
    await page.keyboard.press('Control+Minus')
    await page.keyboard.press('Alt+ArrowLeft')
    expect(await photo.boundingBox()).toEqual(panned)
    await page.getByRole('button', { name: '自由' }).click()
    await page.getByRole('button', { name: '看整张' }).click()
    await expect(page.getByRole('button', { name: '放大' })).toBeFocused()
    expect(await savedCrop()).toEqual(drawn)
  },
)

test(
  'a handle nudged while zoomed in moves only its own edge',
  { tag: '@webkit' },
  async ({ page }) => {
    const { photo, fit, savedCrop, dragBy } = await openCrop(page, own('nudge'))
    await page.mouse.move(fit.x + fit.width / 2, fit.y + 1)
    await page.mouse.wheel(0, -300)
    await expect
      .poll(async () => (await photo.boundingBox())?.width ?? 0)
      .toBeGreaterThan(fit.width * 1.4)
    const edge = page.locator('.cropsel [data-edge="n"]')
    const start = await above(page, edge)
    const [top, zoomed] = await Promise.all([edge.boundingBox(), photo.boundingBox()])
    if (!top || !zoomed) throw new Error('no crop handle')
    await dragBy(middle(top), 0, 30)
    expect(Math.abs((await above(page, edge)) - (start + 30))).toBeLessThan(2)
    const scale = 1200 / zoomed.width
    const height = Math.round(zoomed.height * scale)
    const saved = await savedCrop()
    expect(saved).toBeTruthy()
    if (!saved) return
    expect(saved.x).toBe(0)
    expect(saved.width).toBe(1200)
    expect(Math.abs(saved.y - 30 * scale)).toBeLessThan(3)
    expect(Math.abs(saved.y + saved.height - height)).toBeLessThan(2)
  },
)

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

test('a removed photo can be undone, and each change shows what changed and can be undone on its own', async ({
  page,
}) => {
  await editor('changes@example.com')
  await signIn(page, 'changes@example.com')
  await page.getByRole('link', { name: '亳都东巷老街' }).click()
  const photos = page.getByRole('button', { name: '删除照片' })
  await expect(photos).toHaveCount(2)
  await photos.first().click()
  await expect(page.getByText('照片已删除')).toBeVisible()
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(photos).toHaveCount(2)
  await page.getByLabel('地点（英文）').fill('Zhengzhou, Henan')
  await page.getByRole('link', { name: '发布 1', exact: true }).click()

  await page.getByRole('button', { name: '看看改了什么' }).click()
  const details = page.locator('.change-details')
  await expect(details.getByText('地点（英文）')).toBeVisible()
  await expect(details.locator('del')).toHaveText('Zhengzhou, China')
  await expect(details.locator('ins')).toHaveText('Zhengzhou, Henan')

  await page.getByRole('button', { name: '撤销这处修改：亳都东巷老街' }).click()
  await expect(page.getByRole('heading', { name: '网站已是最新' })).toBeVisible()
  await expect(page.getByText('已恢复成网站上的样子')).toBeVisible()
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(page.getByRole('link', { name: '亳都东巷老街' })).toBeVisible()
})

test('deleting a project or a category can be undone, and discarding everything clears the list', async ({
  page,
}) => {
  await editor('undo-delete@example.com')
  await signIn(page, 'undo-delete@example.com')
  await page.getByRole('link', { name: '亳都东巷老街' }).click()
  await page.getByRole('button', { name: '删除这个案例' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '删除案例' }).click()
  await expect(page.getByText('案例已删除')).toBeVisible()
  await expect(page.getByRole('link', { name: '亳都东巷老街' })).toBeHidden()
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(page.getByRole('link', { name: '亳都东巷老街' })).toBeVisible()

  await page.getByRole('link', { name: '管理分类' }).click()
  const remove = page.getByRole('button', { name: '删除分类' })
  await expect(remove.first()).toBeVisible()
  const before = await remove.count()
  await page.getByRole('button', { name: '添加分类' }).click()
  await expect(remove).toHaveCount(before + 1)
  await remove.last().click()
  await expect(page.getByText('分类已删除')).toBeVisible()
  await expect(remove).toHaveCount(before)
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(remove).toHaveCount(before + 1)

  await page.getByRole('link', { name: '发布 1', exact: true }).click()
  await page.getByRole('button', { name: '放弃我的修改，载入最新内容' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '放弃修改' }).click()
  await expect(page.getByRole('heading', { name: '网站已是最新' })).toBeVisible()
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
