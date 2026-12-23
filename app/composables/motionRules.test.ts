import { describe, expect, it } from 'vitest'
import { carryEnding, keptPlaces, paintedBox, samePhoto, sceneAction } from './motionRules'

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
    expect(samePhoto('/logo.png', '/logo.png')).toBe(true)
  })

  it('fades the photo away when it has nowhere to land', () => {
    expect(carryEnding({ found: false, fromWhole: true, toWhole: false, sameSource: false })).toBe(
      'carry-lost',
    )
  })
})

describe('category switch', () => {
  it('keeps the name of a photo that stays in the same frame; moved or new photos change names', () => {
    const before = [
      { photo: 'a', box: '0,0,100,100' },
      { photo: 'b', box: '100,0,100,100' },
    ]
    const after = [
      { photo: 'a', box: '0,0,100,100' },
      { photo: 'b', box: '0,100,100,100' },
      { photo: 'c', box: '100,0,100,100' },
    ]
    expect(keptPlaces(before, after)).toEqual([after[0]])
  })
})

const H = 1000
const at = (top: number) => ({ top, bottom: top + 200 })

describe('Our Company arrivals', () => {
  it('leaves alone what is on screen when the page opens', () => {
    expect(sceneAction('new', at(300), H, 0.94, false)).toBe('finish')
  })

  it('gets ready below the screen and plays once met on the way down', () => {
    expect(sceneAction('new', at(1200), H, 0.94, false)).toBe('arm')
    expect(sceneAction('armed', at(950), H, 0.94, false)).toBe('none')
    expect(sceneAction('armed', at(900), H, 0.94, false)).toBe('play')
    expect(sceneAction('armed', at(950), H, 0.94, true)).toBe('play')
  })

  it('shows nothing when scrolling up: what was passed is already whole', () => {
    expect(sceneAction('armed', at(-300), H, 0.94, false)).toBe('finish')
    expect(sceneAction('played', at(-300), H, 0.94, false)).toBe('none')
    expect(sceneAction('armed', at(1200), H, 0.94, false)).toBe('none')
    expect(sceneAction('played', at(300), H, 0.94, false)).toBe('none')
  })
})
