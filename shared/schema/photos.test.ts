import { describe, expect, it } from 'vitest'
import { photoPath } from './photos.ts'

const photo = { id: 'ab12', width: 800, height: 600 }

describe('photo address', () => {
  it.each(['avif', 'webp'] as const)('an unedited photo is /photos/{id}/{width}.%s', (format) => {
    expect(photoPath(photo, 960, format)).toBe(`/photos/ab12/960.${format}`)
  })

  it('a crop without rotation has rotation 0', () => {
    const crop = { x: 10, y: 20, width: 300, height: 200 }
    expect(photoPath({ ...photo, crop }, 480, 'webp')).toBe('/photos/ab12/0-10-20-300-200/480.webp')
  })

  it.each([
    [90, '90-0-0-600-800'],
    [180, '180-0-0-800-600'],
    [270, '270-0-0-600-800'],
  ] as const)('rotation %i alone crops to the whole rotated photo', (rotate, edit) => {
    expect(photoPath({ ...photo, rotate }, 960, 'avif')).toBe(`/photos/ab12/${edit}/960.avif`)
  })

  it('a different crop gives a different address', () => {
    const a = photoPath({ ...photo, crop: { x: 0, y: 0, width: 400, height: 300 } }, 960, 'webp')
    const b = photoPath({ ...photo, crop: { x: 1, y: 0, width: 400, height: 300 } }, 960, 'webp')
    expect(a).not.toBe(b)
  })

  it('the focus point does not change the address', () => {
    expect(photoPath({ ...photo, focus: { x: 0.2, y: 0.8 } }, 960, 'webp')).toBe(
      '/photos/ab12/960.webp',
    )
  })
})
