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

  it('steps aside while a marked element sits under the header', async () => {
    let state: ReturnType<typeof useHeaderScroll> | undefined
    const wrapper = await mountSuspended(
      defineComponent({
        setup() {
          state = useHeaderScroll()
          return () =>
            h('div', { style: 'height: 4000px' }, [
              h('header', { class: 'site-header' }),
              h('nav', { 'data-header-clear': '' }),
            ])
        },
      }),
      { attachTo: document.body },
    )
    const box = (top: number, bottom: number) => () =>
      ({ top, bottom, height: bottom - top }) as DOMRect
    for (const el of document.querySelectorAll('.site-header'))
      el.getBoundingClientRect = box(0, 76)
    for (const el of document.querySelectorAll('[data-header-clear]'))
      el.getBoundingClientRect = box(40, 84)
    scrollTo(40)
    expect(state?.value.visibility).toBe('gone')
    for (const el of document.querySelectorAll('[data-header-clear]'))
      el.getBoundingClientRect = box(-150, -100)
    scrollTo(400)
    scrollTo(300)
    expect(state?.value.visibility).toBe('gone')
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(state?.value.visibility).toBe('shown')
    wrapper.unmount()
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
