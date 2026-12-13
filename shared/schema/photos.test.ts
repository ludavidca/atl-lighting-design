import { describe, expect, it } from 'vitest'
import { photoPath } from './photos.ts'

const photo = { id: 'ab12', width: 800, height: 600 }
const crop = { x: 10, y: 20, width: 300, height: 200 }

describe('photo address', () => {
  it.each([
    ['unedited', photo, '/photos/ab12/960.webp'],
    ['with a focus point only', { ...photo, focus: { x: 0.2, y: 0.8 } }, '/photos/ab12/960.webp'],
    ['cropped', { ...photo, crop }, '/photos/ab12/0-10-20-300-200/960.webp'],
    [
      'rotated 90, cropping to the whole rotated photo',
      { ...photo, rotate: 90 as const },
      '/photos/ab12/90-0-0-600-800/960.webp',
    ],
    ['rotated 180', { ...photo, rotate: 180 as const }, '/photos/ab12/180-0-0-800-600/960.webp'],
  ])('%s', (_, image, path) => {
    expect(photoPath(image, 960, 'webp')).toBe(path)
  })

  it('serves AVIF too', () => {
    expect(photoPath(photo, 480, 'avif')).toBe('/photos/ab12/480.avif')
  })
})
