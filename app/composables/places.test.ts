import { describe, expect, it } from 'vitest'
import { keepPlace, keptPlace, takePlace } from './places'

describe('places', () => {
  it('keeps a place by kind and page until it is taken', () => {
    keepPlace('slide', '/', 3)
    keepPlace('opensOn', '/', '/photos/a/1.avif')
    expect(keptPlace('slide', '/')).toBe(3)
    expect(keptPlace('slide', '/projects')).toBeUndefined()
    expect(takePlace('opensOn', '/')).toBe('/photos/a/1.avif')
    expect(takePlace('opensOn', '/')).toBeUndefined()
    expect(keptPlace('slide', '/')).toBe(3)
  })
})
