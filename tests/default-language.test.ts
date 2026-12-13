import { $fetch, setup } from '@nuxt/test-utils/e2e'
import type {} from '@nuxtjs/i18n'
import { describe, expect, it } from 'vitest'

describe('T001-1 with Chinese as the default language', async () => {
  await setup({ nuxtConfig: { i18n: { defaultLocale: 'cn' } } })

  it('puts Chinese at / and English at /en/', async () => {
    const root = await $fetch<string>('/')
    expect(root).toContain('lang="zh-Hans"')
    expect(root).toContain('上海艾特照明设计')

    const english = await $fetch<string>('/en/')
    expect(english).toContain('lang="en"')
    expect(english).toContain('ATL Lighting Design')
  })
})
