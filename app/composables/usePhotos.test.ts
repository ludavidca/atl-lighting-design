import { describe, expect, it, vi } from 'vitest'
import {
  focusPosition,
  nearBottom,
  photoSources,
  readyWithin,
  stepIndex,
  swipeStep,
} from './usePhotos'

const wide = { id: 'w1', width: 3000, height: 2000 }

describe('photo sources', () => {
  it('T005-1 offers AVIF and WebP at every made width, so each screen picks its size', () => {
    const { avif, webp, fallback } = photoSources(wide)
    expect(avif).toBe(
      '/photos/w1/480.avif 480w, /photos/w1/960.avif 960w, /photos/w1/1600.avif 1600w, /photos/w1/2560.avif 2560w',
    )
    expect(webp).toContain('/photos/w1/2560.webp 2560w')
    expect(fallback).toBe('/photos/w1/960.webp')
  })

  it('T005-4 a very small photo is offered only at its own size', () => {
    expect(photoSources({ id: 's1', width: 300, height: 200 })).toEqual({
      avif: '/photos/s1/300.avif 300w',
      webp: '/photos/s1/300.webp 300w',
      fallback: '/photos/s1/300.webp',
    })
  })

  it('a cropped photo comes from its edited copy', () => {
    const cropped = { ...wide, crop: { x: 0, y: 0, width: 1000, height: 1000 } }
    expect(photoSources(cropped).fallback).toBe('/photos/w1/0-0-0-1000-1000/960.webp')
  })
})

describe('focus point', () => {
  it('moves what a small tile shows, and centres without one', () => {
    expect(focusPosition({ ...wide, focus: { x: 0.4, y: 0.55 } })).toBe('40% 55%')
    expect(focusPosition(wide)).toBe('50% 50%')
  })
})

describe('stepping through photos', () => {
  it('wraps round at both ends', () => {
    expect(stepIndex(5, 1, 6)).toBe(0)
    expect(stepIndex(0, -1, 6)).toBe(5)
  })

  it('T005-3 a single photo stays put', () => {
    expect(stepIndex(0, 1, 1)).toBe(0)
  })
})

describe('thumbnails near the bottom', () => {
  const frame = { left: 0, right: 900, top: 0, bottom: 600, height: 600 }

  it('show only in the bottom fifth of the photo', () => {
    expect(nearBottom({ x: 450, y: 590 }, frame)).toBe(true)
    expect(nearBottom({ x: 450, y: 300 }, frame)).toBe(false)
    expect(nearBottom({ x: 950, y: 590 }, frame)).toBe(false)
  })

  it('keep a usable band on a short photo', () => {
    expect(nearBottom({ x: 10, y: 200 }, { ...frame, bottom: 300, height: 300 })).toBe(true)
  })
})

describe('swipes', () => {
  it('T005-2 a sideways swipe steps; a mostly upright one scrolls', () => {
    expect(swipeStep({ x: -80, y: 10 })).toBe(1)
    expect(swipeStep({ x: 80, y: 10 })).toBe(-1)
    expect(swipeStep({ x: 30, y: 0 })).toBe(0)
    expect(swipeStep({ x: 60, y: 90 })).toBe(0)
  })

  it('follow the picture when the stage is turned sideways', () => {
    expect(swipeStep({ x: 0, y: -80 }, true)).toBe(1)
    expect(swipeStep({ x: -80, y: 0 }, true)).toBe(0)
  })
})

describe('waiting for photos', () => {
  it('T005-6 gives up waiting at the cap', async () => {
    vi.useFakeTimers()
    const done = vi.fn()
    void readyWithin([new Promise(() => {})], 2000).then(done)
    await vi.advanceTimersByTimeAsync(1999)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('T005-7 a failed photo does not hold the page', async () => {
    await expect(readyWithin([Promise.reject(new Error('gone'))], 2000)).resolves.toBeUndefined()
  })
})
