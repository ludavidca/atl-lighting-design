import { describe, expect, it } from 'vitest'
import { photoPath, photoWidths, pixelProblem, uploadProblem } from './photos.ts'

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
    ['300 wide', { width: 300, height: 200 }, [300]],
    ['1100 wide', { width: 1100, height: 800 }, [480, 960, 1100]],
    ['2560 wide', { width: 2560, height: 1700 }, [480, 960, 1600, 2560]],
    ['8000 wide', { width: 8000, height: 5300 }, [480, 960, 1600, 2560]],
    [
      'cropped to 700',
      { width: 8000, height: 5300, crop: { x: 0, y: 0, width: 700, height: 500 } },
      [480, 700],
    ],
    [
      '1100 by 2000, turned on its side',
      { width: 1100, height: 2000, rotate: 90 as const },
      [480, 960, 1600, 2000],
    ],
  ])('%s gets %j, never larger', (_, image, widths) => {
    expect(photoWidths(image)).toEqual(widths)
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

describe('photo pixel check before upload', () => {
  const u16 = (value: number) => [value >> 8, value & 0xff]
  const u32 = (value: number) => [...u16(value >>> 16), ...u16(value & 0xffff)]
  const le24 = (value: number) => [value & 0xff, (value >> 8) & 0xff, value >> 16]
  const jpeg = (width: number, height: number) =>
    new Uint8Array([
      0xff,
      0xd8,
      0xff,
      0xe1,
      ...u16(6),
      0,
      0,
      0,
      0,
      0xff,
      0xc0,
      ...u16(17),
      8,
      ...u16(height),
      ...u16(width),
      3,
    ])
  const png = (width: number, height: number) =>
    new Uint8Array([
      0x89,
      0x50,
      0x4e,
      0x47,
      13,
      10,
      26,
      10,
      ...u32(13),
      0x49,
      0x48,
      0x44,
      0x52,
      ...u32(width),
      ...u32(height),
    ])
  const webp = (chunk: string, body: number[]) =>
    new Uint8Array([...new TextEncoder().encode(`RIFF\0\0\0\0WEBP${chunk}\0\0\0\0`), ...body])
  const side = 16383
  const lossy = [0, 0, 0, 0x9d, 0x01, 0x2a, side & 0xff, side >> 8, side & 0xff, side >> 8]
  const bits = ((side - 1) << 14) | (side - 1)
  const lossless = [
    0x2f,
    bits & 0xff,
    (bits >> 8) & 0xff,
    (bits >> 16) & 0xff,
    bits >>> 24,
    0,
    0,
    0,
    0,
    0,
  ]

  it.each([
    ['a GFX100 II JPEG, 11648 × 8736', jpeg(11648, 8736), undefined],
    ['a 16384 × 12288 JPEG', jpeg(16384, 12288), 'photo-pixels'],
    ['a 20000 × 10001 PNG', png(20000, 10001), 'photo-pixels'],
    ['a 4000 × 3000 WebP', webp('VP8X', [0, 0, 0, 0, ...le24(3999), ...le24(2999)]), undefined],
    ['a 16383 × 16383 lossy WebP', webp('VP8 ', lossy), 'photo-pixels'],
    ['a 16383 × 16383 lossless WebP', webp('VP8L', lossless), 'photo-pixels'],
    ['a WebP with an unknown first chunk', webp('ALPH', lossy), undefined],
    ['a JPEG cut off before its size', jpeg(1, 1).subarray(0, 12), undefined],
    ['a file with no readable header', new Uint8Array([1, 2, 3]), undefined],
  ])('%s', (_, bytes, problem) => {
    expect(pixelProblem(bytes)).toBe(problem)
  })
})
