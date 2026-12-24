import { expect, type Page } from '@playwright/test'

const PROJECT_ID = 'demo-atl-lighting-design'
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`
const FAKE_GITHUB = `http://127.0.0.1:${process.env.FAKE_GITHUB_PORT ?? '9290'}`

async function identity(path: string, body: object) {
  const response = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/${path}?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify(body),
  })
  return (await response.json()) as { localId?: string }
}

export async function editor(email: string) {
  const { localId } = await identity('accounts:signUp', { email, password: 'emulator-password' })
  await identity(`projects/${PROJECT_ID}/accounts:update`, {
    localId,
    emailVerified: true,
    customAttributes: JSON.stringify({ editor: true, editorEmail: email }),
  })
}

export async function linkFor(email: string) {
  const { oobCodes } = (await (
    await fetch(`${AUTH}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)
  ).json()) as { oobCodes: { email: string; oobLink: string }[] }
  return oobCodes.filter((code) => code.email === email).at(-1)?.oobLink ?? ''
}

export async function signIn(page: Page, email: string) {
  await page.goto('/admin')
  await page.getByLabel('邮箱').fill(email)
  await page.getByRole('button', { name: '发送登录链接' }).click()
  await expect(page.getByRole('heading', { name: '去邮箱点开链接' })).toBeVisible()
  await page.goto(await linkFor(email))
  await expect(page.getByRole('heading', { name: '案例' })).toBeVisible({ timeout: 30_000 })
}

export const fake = async (control: string, path = ''): Promise<unknown> =>
  (await fetch(`${FAKE_GITHUB}/fake/${control}?path=${encodeURIComponent(path)}`)).json()

export async function committed(path: string): Promise<unknown> {
  await expect
    .poll(async () => typeof (await fake('file', path)), { timeout: 30_000 })
    .toBe('string')
  return JSON.parse((await fake('file', path)) as string) as unknown
}
