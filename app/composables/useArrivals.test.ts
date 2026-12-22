import { describe, expect, it } from 'vitest'
import { sceneAction } from './useArrivals'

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
    expect(sceneAction('played', at(300), H, 0.94, false)).toBe('none')
  })
})
