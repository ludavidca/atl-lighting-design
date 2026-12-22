import { describe, expect, it } from 'vitest'
import { carryEnding, paintedBox, samePhoto } from './carry'

describe('photo carry', () => {
  it('travels as the picture itself, not the box around a whole photo', () => {
    expect(
      paintedBox({ width: 1000, height: 500 }, { width: 2000, height: 2000 }, [0.5, 0.5]),
    ).toEqual({ width: 500, height: 500, left: 250, top: 0 })
    expect(
      paintedBox({ width: 1000, height: 500 }, { width: 2000, height: 2000 }, [0, 0.5]).left,
    ).toBe(0)
  })

  it('never shows two pictures when the same photo lands whole or cropped', () => {
    const move = { found: true, fromWhole: false, toWhole: true, sameSource: true }
    expect(carryEnding(move)).toBe('carry-new')
    expect(carryEnding({ ...move, fromWhole: true, toWhole: false })).toBe('carry-old')
    expect(carryEnding({ ...move, sameSource: false })).toBe('plain')
  })

  it('knows a photo by its id, whatever size each side loaded', () => {
    expect(samePhoto('/photos/abc/480.avif', '/photos/abc/1600.avif')).toBe(true)
    expect(samePhoto('/photos/abc/480.avif', '/photos/def/480.avif')).toBe(false)
  })

  it('fades the photo away when it has nowhere to land', () => {
    expect(carryEnding({ found: false, fromWhole: true, toWhole: false, sameSource: false })).toBe(
      'carry-lost',
    )
  })
})
