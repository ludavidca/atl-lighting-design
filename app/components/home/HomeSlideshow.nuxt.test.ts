import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import HomeSlideshow, { type Slide } from './HomeSlideshow.vue'

const slide = (id: string): Slide => ({ image: { id, width: 3000, height: 2000 } })
const three = [slide('first'), slide('second'), slide('third')]

function reduceMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query.includes('reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

async function mount(slides: Slide[]) {
  const wrapper = await mountSuspended(HomeSlideshow, { props: { slides, aboutId: 'about' } })
  const current = () => wrapper.find('.slide.current img').attributes('src') ?? ''
  const press = (name: string) => wrapper.find(`.${name}`).trigger('click')
  return { wrapper, current, press }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('HomeSlideshow', () => {
  it('T010-1 moves on by itself, steps both ways, wraps around and pauses', async () => {
    vi.useFakeTimers()
    reduceMotion(false)
    const { current, press } = await mount(three)
    expect(current()).toContain('first')

    await vi.advanceTimersByTimeAsync(6000)
    expect(current()).toContain('second')

    await press('previous')
    await press('previous')
    expect(current()).toContain('third')
    await press('next')
    expect(current()).toContain('first')

    await press('pause')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(current()).toContain('first')
  })

  it('T010-1 waits after a manual step before moving on again', async () => {
    vi.useFakeTimers()
    reduceMotion(false)
    const { current, press } = await mount(three)
    await press('next')
    await vi.advanceTimersByTimeAsync(6000)
    expect(current()).toContain('second')
    await vi.advanceTimersByTimeAsync(6000)
    expect(current()).toContain('third')
  })

  it('T010-1 does not move by itself and has no pause when motion is reduced', async () => {
    vi.useFakeTimers()
    reduceMotion(true)
    const { wrapper, current } = await mount(three)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(current()).toContain('first')
    expect(wrapper.find('.pause').exists()).toBe(false)
  })

  it('T010-2 one slide has no arrows or pause', async () => {
    reduceMotion(false)
    const { wrapper } = await mount([slide('only')])
    expect(wrapper.find('.steps').exists()).toBe(false)
    expect(wrapper.find('.down').exists()).toBe(true)
  })
})
