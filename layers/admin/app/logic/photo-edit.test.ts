import { describe, expect, it } from 'vitest'
import { focusAt, fromCropper, toCropper } from './photo-edit'
import { steppedYear, typedYear, yearBounds } from './years'

const photo = { id: 'p', width: 3000, height: 2000 }

describe('crop and focus', () => {
  it('turns the crop box on the shown picture into original pixels, and back', () => {
    const edit = fromCropper({ x: 100, y: 50, width: 600, height: 400, rotate: 0 }, photo, 1500)
    expect(edit).toEqual({ crop: { x: 200, y: 100, width: 1200, height: 800 } })
    expect(edit.crop && toCropper(edit.crop, photo, 1500)).toEqual({
      x: 100,
      y: 50,
      width: 600,
      height: 400,
    })
  })

  it('a quarter turn swaps the sides, a box over the whole photo is no crop, and the box stays inside', () => {
    expect(
      fromCropper({ x: 0, y: 0, width: 1000, height: 1500, rotate: -270 }, photo, 1500),
    ).toEqual({ rotate: 90 })
    expect(
      fromCropper({ x: -4, y: 900, width: 1500, height: 400, rotate: 0 }, photo, 1500),
    ).toEqual({
      crop: { x: 0, y: 1800, width: 3000, height: 200 },
    })
  })

  it('a focus point stays on the photo', () => {
    expect(focusAt(1.2, 0.33333)).toEqual({ x: 1, y: 0.333 })
    expect(focusAt(-0.1, 0.5)).toEqual({ x: 0, y: 0.5 })
  })
})

describe('years', () => {
  const bounds = yearBounds(2026)

  it('accepts a four-digit year the schema allows, up to next year; empty means no year', () => {
    expect(bounds).toEqual({ min: 1990, max: 2027 })
    expect(typedYear(' 2019 ', bounds)).toBe(2019)
    expect(typedYear('', bounds)).toBeNull()
    expect(typedYear('1989', bounds)).toBe('invalid')
    expect(typedYear('2028', bounds)).toBe('invalid')
    expect(typedYear('19', bounds)).toBe('invalid')
  })

  it('stepping starts from this year and stops at the bounds', () => {
    expect(steppedYear(undefined, -1, bounds, 2026)).toBe(2026)
    expect(steppedYear(2027, 1, bounds, 2026)).toBe(2027)
    expect(steppedYear(1990, -1, bounds, 2026)).toBe(1990)
    expect(steppedYear(2000, 1, bounds, 2026)).toBe(2001)
  })
})
