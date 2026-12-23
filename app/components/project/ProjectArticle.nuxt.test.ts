import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ProjectArticle from './ProjectArticle.vue'

const project = {
  slug: 'xirang-hotel',
  title: { en: 'Xirang Hotel', cn: '息壤酒店' },
  location: { en: 'Lake Tai, China', cn: '太湖' },
  address: { en: 'Shore of Lake Tai', cn: '太湖之滨' },
  year: 2024,
  images: [{ id: 'gallery-hall', width: 3000, height: 2000 }],
}

const awards = [
  { id: 'gold', name: 'Gold', note: '2024', shortlisted: false },
  { id: 'darc', name: '高预算场所', note: '2022年', shortlisted: true },
]

describe('ProjectArticle', () => {
  it('shows the address under the place, and words a shortlisting as the language does', async () => {
    const wrapper = await mountSuspended(ProjectArticle, {
      props: {
        project,
        category: undefined,
        awards,
        backTo: '/projects',
        previous: undefined,
        next: undefined,
      },
    })
    const place = () =>
      wrapper
        .findAll('dd')
        .slice(0, 2)
        .map((value) => value.text())
    const prizes = () => wrapper.findAll('.award').map((award) => award.text())
    expect(place()).toEqual(['Lake Tai, China', 'Shore of Lake Tai'])
    expect(prizes()).toEqual(['Gold2024', 'Shortlisted, 高预算场所2022年'])

    const { $i18n } = useNuxtApp()
    await $i18n.setLocale('cn')
    await $i18n.finalizePendingLocaleChange()
    await nextTick()
    expect(place()).toEqual(['太湖', '太湖之滨'])
    expect(prizes()).toEqual(['Gold2024', '入围高预算场所2022年'])
    await $i18n.setLocale('en')
    await $i18n.finalizePendingLocaleChange()
  })
})
