import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h } from 'vue'
import { useHeaderScroll } from './useHeaderScroll'
import { useSiteNav } from './useSiteNav'

const scrollTo = (y: number) => {
  window.scrollTo({ top: y, left: 0, behavior: 'instant' })
  window.dispatchEvent(new Event('scroll'))
}

describe('useHeaderScroll', () => {
  it('stops following the scroll once its component is gone', async () => {
    let state: ReturnType<typeof useHeaderScroll> | undefined
    const wrapper = await mountSuspended(
      defineComponent({
        setup() {
          state = useHeaderScroll()
          return () => h('div', { style: 'height: 4000px' })
        },
      }),
    )
    scrollTo(100)
    scrollTo(400)
    expect(state?.value.visibility).toBe('gone')
    wrapper.unmount()
    scrollTo(0)
    expect(state?.value.visibility).toBe('gone')
  })
})

describe('useSiteNav', () => {
  it('lists only the sections that have a page yet', async () => {
    let items: ReturnType<typeof useSiteNav> | undefined
    await mountSuspended(
      defineComponent({
        setup() {
          items = useSiteNav()
          return () => h('nav')
        },
      }),
    )
    expect(items?.value.map((item) => item.section)).toEqual([
      'projects',
      'news',
      'awards',
      'contact',
    ])
  })
})
