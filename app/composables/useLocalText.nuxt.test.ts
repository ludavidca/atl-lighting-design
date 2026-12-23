import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h } from 'vue'
import { useLocalText } from './useLocalText'

describe('useLocalText', () => {
  it('picks the text in the page language', async () => {
    const wrapper = await mountSuspended(
      defineComponent({
        setup() {
          const say = useLocalText()
          return () => h('p', say({ en: 'Contact', cn: '联系' }))
        },
      }),
    )
    expect(wrapper.text()).toBe('Contact')
    const { $i18n } = useNuxtApp()
    await $i18n.setLocale('cn')
    await $i18n.finalizePendingLocaleChange()
    await nextTick()
    expect(wrapper.text()).toBe('联系')
    await $i18n.setLocale('en')
    await $i18n.finalizePendingLocaleChange()
  })
})
