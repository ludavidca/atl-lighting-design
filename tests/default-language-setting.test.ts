import { expect, it, vi } from 'vitest'

vi.mock('../shared/schema/locales', async (original) => ({
  ...(await original()),
  DEFAULT_LOCALE: 'cn',
}))

it('T001-1 the site takes its default language from the one setting', async () => {
  vi.stubGlobal('defineNuxtConfig', (config: object) => config)
  const file = new URL('../nuxt.config.ts', import.meta.url).pathname
  const { default: config } = (await import(file)) as { default: unknown }

  expect(config).toMatchObject({ i18n: { defaultLocale: 'cn' } })
})
