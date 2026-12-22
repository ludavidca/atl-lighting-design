import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import HomeAbout from './HomeAbout.vue'

const home = {
  about: [],
  values: [],
  figures: [],
  designer: {
    name: { en: 'Richard Wang', cn: '汪建平' },
    bio: [
      { en: 'More than 30 years in lighting', cn: '深耕照明行业30余年' },
      { en: 'National Class 1 Lighting Designer', cn: '国家一级照明设计师' },
    ],
    positions: [
      {
        organisation: { en: 'Shanghai Illuminating Engineering Society', cn: '上海市照明学会' },
        title: { en: 'Council member', cn: '理事' },
      },
    ],
  },
}

describe('HomeAbout', () => {
  it('shows each bio line on its own and each appointment as organisation and title', async () => {
    const wrapper = await mountSuspended(HomeAbout, { props: { home } })
    expect(wrapper.findAll('.bio').map((line) => line.text())).toEqual([
      'More than 30 years in lighting',
      'National Class 1 Lighting Designer',
    ])
    expect(wrapper.findAll('.positions li span').map((cell) => cell.text())).toEqual([
      'Shanghai Illuminating Engineering Society',
      'Council member',
    ])
  })
})
