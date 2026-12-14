import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h, ref, type Ref } from 'vue'
import { preparePhoto, useNearby, usePlaceholder, useSwipe, useThumbnails } from './usePhotos'
import type { Step } from './photos'

const image = { id: 'gallery-hall', width: 3000, height: 2000 }

async function within<T>(use: () => T): Promise<{ state: T; unmount: () => void }> {
  let state: T | undefined
  const wrapper = await mountSuspended(
    defineComponent({
      setup() {
        state = use()
        return () => h('div')
      },
    }),
  )
  if (state === undefined) throw new Error('not set up')
  return {
    state,
    unmount: () => {
      wrapper.unmount()
    },
  }
}

const touch = (type: string, points: [number, number][], changed = points) => {
  const list = (from: [number, number][]) =>
    from.map(
      ([clientX, clientY], identifier) =>
        new Touch({ identifier, target: document.body, clientX, clientY }),
    )
  return new TouchEvent(type, {
    touches: list(points),
    changedTouches: list(changed),
    cancelable: true,
  })
}

const pointer = (y: number, pointerType = 'mouse', target: Element = document.body) => {
  const event = new PointerEvent('pointermove', { pointerType, clientX: 450, clientY: y })
  Object.defineProperty(event, 'target', { value: target })
  return event
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('preparePhoto', () => {
  it('decodes the photo the page would pick, AVIF first', async () => {
    const decode = vi.spyOn(HTMLImageElement.prototype, 'decode').mockResolvedValue()
    await preparePhoto(image, '100vw')
    const img: unknown = decode.mock.contexts[0]
    if (!(img instanceof HTMLImageElement)) throw new Error('nothing decoded')
    expect(img.previousElementSibling?.getAttribute('srcset')).toContain('.avif')
    decode.mockRestore()
  })
})

describe('usePlaceholder', () => {
  it('has nothing to show on the client before a built page carries one', async () => {
    const { state } = await within(() => usePlaceholder(() => image))
    expect(state.value).toBeUndefined()
  })
})

describe('useNearby', () => {
  it('turns on once the element comes within reach, and stops watching it', async () => {
    let report: ((entries: { isIntersecting: boolean; target: Element }[]) => void) | undefined
    const unobserve = vi.fn()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof report) {
          report = callback
        }
        observe = vi.fn()
        unobserve = unobserve
      },
    )
    const element = document.createElement('div')
    const target: Ref<HTMLElement | null> = ref(element)
    const { state, unmount } = await within(() => useNearby(target))
    report?.([{ isIntersecting: false, target: element }])
    expect(state.value).toBe(false)
    report?.([{ isIntersecting: true, target: element }])
    expect(state.value).toBe(true)
    unmount()
    expect(unobserve).toHaveBeenCalledWith(element)
  })

  it('stays off when there is no element to watch', async () => {
    const { state, unmount } = await within(() => useNearby(ref(null)))
    unmount()
    expect(state.value).toBe(false)
  })
})

describe('useThumbnails', () => {
  const frame = { left: 0, right: 900, top: 0, bottom: 600, height: 600 }

  it('show while the mouse is near the bottom, and go a moment after it leaves', async () => {
    vi.useFakeTimers()
    const { state } = await within(() => useThumbnails(() => frame))
    state.onPointer(pointer(100))
    expect(state.near.value).toBe(false)
    state.onPointer(pointer(590))
    expect([state.near.value, state.wanted.value]).toEqual([true, true])
    state.onLeave()
    expect(state.near.value).toBe(true)
    vi.advanceTimersByTime(300)
    expect(state.near.value).toBe(false)
  })

  it('stay while the mouse is over the row itself', async () => {
    const row = document.createElement('div')
    row.className = 'thumbs'
    const { state } = await within(() => useThumbnails(() => frame))
    state.onPointer(pointer(100, 'mouse', row))
    expect(state.near.value).toBe(true)
  })

  it('ignore touch, and a viewer with one photo', async () => {
    const { state } = await within(() => useThumbnails(() => frame))
    state.onPointer(pointer(590, 'touch'))
    const single = await within(() => useThumbnails(() => undefined))
    single.state.onPointer(pointer(590))
    expect([state.near.value, single.state.near.value]).toEqual([false, false])
  })

  it('do not hide after their viewer is gone', async () => {
    vi.useFakeTimers()
    const { state, unmount } = await within(() => useThumbnails(() => frame))
    state.onPointer(pointer(590))
    state.onLeave()
    unmount()
    vi.advanceTimersByTime(300)
    expect(state.near.value).toBe(true)
  })
})

describe('useSwipe', () => {
  const swipe = (dx: number, dy = 0, turned = false) => {
    const steps: Step[] = []
    const handlers = useSwipe(
      (by) => steps.push(by),
      () => turned,
    )
    handlers.onTouchStart(touch('touchstart', [[200, 300]]))
    handlers.onTouchEnd(touch('touchend', [], [[200 + dx, 300 + dy]]))
    return steps
  }

  it('steps forward on a swipe left and back on a swipe right, not on a nudge', () => {
    expect([...swipe(-80), ...swipe(80), ...swipe(-10)]).toEqual([1, -1])
  })

  it('reads an up-and-down swipe when the photo is turned sideways', () => {
    expect(swipe(0, -80, true)).toEqual([1])
  })

  it('ignores a two-finger pinch and any swipe while zoomed in', () => {
    const steps: Step[] = []
    const handlers = useSwipe((by) => steps.push(by))
    handlers.onTouchStart(touch('touchstart', [[200, 300]]))
    handlers.onTouchMove(
      touch('touchmove', [
        [200, 300],
        [260, 300],
      ]),
    )
    handlers.onTouchEnd(touch('touchend', [], [[100, 300]]))
    handlers.onTouchStart(
      touch('touchstart', [
        [200, 300],
        [260, 300],
      ]),
    )
    handlers.onTouchEnd(touch('touchend', [], [[100, 300]]))
    vi.stubGlobal('visualViewport', { scale: 2 })
    const move = touch('touchmove', [[200, 300]])
    handlers.onTouchMove(move)
    expect([...steps, ...swipe(-80), move.defaultPrevented]).toEqual([false])
  })

  it('keeps the page from scrolling under a one-finger swipe', () => {
    const handlers = useSwipe(() => undefined)
    const move = touch('touchmove', [[200, 300]])
    handlers.onTouchMove(move)
    expect(move.defaultPrevented).toBe(true)
  })
})
