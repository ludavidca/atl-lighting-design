import { describe, expect, it } from 'vitest'
import { photoPath, photoWidths, uploadProblem } from './photos.ts'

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

describe('photo widths', () => {
  it.each([
    [300, [300]],
    [1100, [480, 960, 1100]],
    [2560, [480, 960, 1600, 2560]],
    [8000, [480, 960, 1600, 2560]],
  ])('a photo %i wide gets %j, never larger', (width, widths) => {
    expect(photoWidths(width)).toEqual(widths)
  })
})

describe('photo upload check', () => {
  it.each([
    ['a JPEG under 30 MB', { type: 'image/jpeg', size: 30 * 1024 * 1024 }, undefined],
    ['a 31 MB photo', { type: 'image/jpeg', size: 31 * 1024 * 1024 }, 'photo-too-large'],
    ['an iPhone HEIC photo', { type: 'image/heic', size: 2_000_000 }, 'photo-heic'],
    ['a text file', { type: 'text/plain', size: 100 }, 'photo-type'],
  ])('%s', (_, file, problem) => {
    expect(uploadProblem(file)).toBe(problem)
  })
})
