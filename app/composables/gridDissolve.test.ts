import { describe, expect, it } from 'vitest'
import { keptPlaces } from './gridDissolve'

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
