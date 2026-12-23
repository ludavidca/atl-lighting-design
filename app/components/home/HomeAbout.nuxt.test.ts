import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import HomeAbout from './HomeAbout.vue'

const home = {
  about: [],
  values: [],
  figures: [],
  designer: {
    name: { en: 'Richard Wang', cn: '汪建平' },
    bio: {
      en: ['Fudan University MSc.'],
      cn: ['复旦大学光源与照明工程系硕士', '深耕照明行业30余年'],
    },
    positions: { cn: [{ organisation: '上海市照明学会', title: '理事' }] },
  },
}

describe('HomeAbout', () => {
  it('shows the bio lines of the page language, and the appointments on the Chinese page only', async () => {
    const wrapper = await mountSuspended(HomeAbout, { props: { home } })
    const lines = () => wrapper.findAll('.bio').map((line) => line.text())
    const cells = () => wrapper.findAll('.positions li span').map((cell) => cell.text())
    expect(lines()).toEqual(['Fudan University MSc.'])
    expect(cells()).toEqual([])

    const { $i18n } = useNuxtApp()
    await $i18n.setLocale('cn')
    await $i18n.finalizePendingLocaleChange()
    await nextTick()
    expect(lines()).toEqual(['复旦大学光源与照明工程系硕士', '深耕照明行业30余年'])
    expect(cells()).toEqual(['上海市照明学会', '理事'])
    await $i18n.setLocale('en')
    await $i18n.finalizePendingLocaleChange()
  })
})
