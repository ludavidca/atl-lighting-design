import { describe, expect, it } from 'vitest'
import { editFrom, focusAt } from './photo-edit'
import { steppedYear, typedYear, yearBounds } from './years'

const photo = { id: 'p', width: 3000, height: 2000 }

describe('crop and focus', () => {
  it('a crop over the whole photo is no crop, a quarter turn swaps the sides, and the crop stays inside', () => {
    expect(editFrom({ x: 200.4, y: 99.6, width: 1200, height: 800 }, 0, photo)).toEqual({
      crop: { x: 200, y: 100, width: 1200, height: 800 },
    })
    expect(editFrom({ x: 0, y: 0, width: 2000, height: 3000 }, -270, photo)).toEqual({ rotate: 90 })
    expect(editFrom({ x: 0, y: 0, width: 3000, height: 2000 }, undefined, photo)).toEqual({})
    expect(editFrom({ x: -4, y: 1800, width: 3010, height: 400 }, 0, photo)).toEqual({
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
