import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h, ref } from 'vue'
import { useHeaderScroll } from './useHeaderScroll'
import { usePageChange } from './usePageChange'
import { useReveal } from './useReveal'
import { useSiteNav } from './useSiteNav'

const scrollTo = (y: number) => {
  window.scrollTo({ top: y, left: 0, behavior: 'instant' })
  window.dispatchEvent(new Event('scroll'))
}

afterEach(() => {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
})

describe('useHeaderScroll', () => {
  it('hides the header on the way down and stops listening once gone', async () => {
    let state: ReturnType<typeof useHeaderScroll> | undefined
    const wrapper = await mountSuspended(
      defineComponent({
        setup() {
          state = useHeaderScroll()
          return () => h('div', { style: 'height: 4000px' })
        },
      }),
    )
    expect(state!.value.visibility).toBe('shown')
    scrollTo(100)
    scrollTo(400)
    expect(state!.value.visibility).toBe('gone')
    expect(state!.value.shade).toBe('over')
    wrapper.unmount()
    scrollTo(0)
    expect(state!.value.visibility).toBe('gone')
  })
})

describe('useSiteNav', () => {
  it('lists only the sections that have a page', async () => {
    let items: ReturnType<typeof useSiteNav> | undefined
    await mountSuspended(
      defineComponent({
        setup() {
          items = useSiteNav()
          return () => h('div')
        },
      }),
    )
    expect(items!.value).toEqual([])
  })
})

describe('usePageChange', () => {
  const mountPageChange = () =>
    mountSuspended(
      defineComponent({
        setup() {
          usePageChange()
          return () => h('div')
        },
      }),
    )

  it('starts a new page at the top and keeps the place on a language switch', async () => {
    const wrapper = await mountPageChange()
    const router = useRouter()
    await router.push('/dev/components')
    scrollTo(600)
    vi.spyOn(window, 'scrollTo')
    await router.push('/dev/reveal')
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' })
    vi.mocked(window.scrollTo).mockClear()
    await router.push('/cn/dev/reveal')
    expect(window.scrollTo).not.toHaveBeenCalled()
    expect(router.currentRoute.value.meta.scrollToTop).toBe(false)
    wrapper.unmount()
  })
})

describe('useReveal', () => {
  const animate = Element.prototype.animate
  afterEach(() => {
    Element.prototype.animate = animate
    Reflect.deleteProperty(HTMLImageElement.prototype, 'complete')
  })

  const units = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      h('li', { 'data-reveal': '', 'data-index': i }, [h('img', { src: '' }), h('p', 'text')]),
    )

  const fakeAnimation = () => {
    const animation = {
      playState: 'running',
      cancel: vi.fn(),
      pause: vi.fn(() => (animation.playState = 'paused')),
      finish: vi.fn(() => (animation.playState = 'finished')),
      play: vi.fn(() => (animation.playState = 'running')),
    }
    return animation
  }

  const mountReveal = async (reduce = false) => {
    const made: ReturnType<typeof fakeAnimation>[] = []
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: reduce && query.includes('reduce'),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    )
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const index = Number((this as HTMLElement).dataset.index ?? 0)
      return { top: index * 500, bottom: index * 500 + 400, height: 400 } as DOMRect
    })
    Object.defineProperty(HTMLImageElement.prototype, 'complete', {
      configurable: true,
      get: () => false,
    })
    Element.prototype.animate = vi.fn(() => {
      const animation = fakeAnimation()
      made.push(animation)
      return animation as unknown as Animation
    })
    const wrapper = await mountSuspended(
      defineComponent({
        setup() {
          const root = ref<HTMLElement | null>(null)
          useReveal(root)
          return () => h('ul', { ref: root }, units(6))
        },
      }),
    )
    return { wrapper, made }
  }

  it('brings up only the entries on the first screen, photos waiting for their load', async () => {
    const { wrapper, made } = await mountReveal()
    expect(made).toHaveLength(4)
    expect(made[0]!.pause).toHaveBeenCalled()
    wrapper.find('img').element.dispatchEvent(new Event('load'))
    expect(made[0]!.play).toHaveBeenCalled()
    wrapper.unmount()
    expect(made.every((animation) => animation.cancel.mock.calls.length > 0)).toBe(true)
  })

  it('shows a photo that failed to load at once, without bringing it up', async () => {
    const { wrapper, made } = await mountReveal()
    wrapper.find('img').element.dispatchEvent(new Event('error'))
    expect(made[0]!.finish).toHaveBeenCalled()
    expect(made[0]!.play).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('moves nothing when reduced motion is asked for', async () => {
    const { made } = await mountReveal(true)
    expect(made).toHaveLength(0)
  })
})
