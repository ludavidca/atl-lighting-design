import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { processEdit, processUpload, type StoredMeta } from '../src/photos/process.ts'
import type { PhotoStore } from '../src/photos/store.ts'

function memoryStore(files: Record<string, Buffer> = {}) {
  const data = new Map(Object.entries(files))
  const writes: string[] = []
  const store: PhotoStore = {
    read: async (path) => data.get(path),
    write: async (path, value) => {
      writes.push(path)
      data.set(path, value)
    },
    list: async (prefix) => [...data.keys()].filter((path) => path.startsWith(prefix)),
  }
  return { store, data, writes }
}

const photo = (width: number, height: number, background = '#c84') =>
  sharp({ create: { width, height, channels: 3, background } })
    .jpeg()
    .toBuffer()

const sizeOf = async (data: Buffer | undefined) => {
  const { width, height, format } = await sharp(data).metadata()
  return { width, height, format }
}

const meta = (data: Buffer | undefined) => JSON.parse(String(data)) as StoredMeta

describe('photo processing', () => {
  it.each([
    ['landscape', 3000, 2000, [480, 960, 1600, 2560]],
    ['portrait', 2000, 3000, [480, 960, 1600, 2000]],
    ['small', 300, 200, [300]],
    ['huge', 9000, 6000, [480, 960, 1600, 2560]],
  ])('makes AVIF and WebP at every width up to a %s original', async (_, w, h, widths) => {
    const original = await photo(w, h)
    const { store, data } = memoryStore({ 'originals/p1': original })

    expect(await processUpload(store, 'p1')).toBe('processed')

    for (const width of widths) {
      expect(await sizeOf(data.get(`derived/p1/${width}.avif`))).toEqual({
        width,
        height: Math.round((width * h) / w),
        format: 'heif',
      })
      expect((await sizeOf(data.get(`derived/p1/${width}.webp`))).width).toBe(width)
    }
    expect([...data.keys()].filter((path) => /\.(avif|webp)$/.test(path))).toHaveLength(
      widths.length * 2,
    )
    expect(meta(data.get('derived/p1/meta.json'))).toMatchObject({ width: w, height: h })
    expect(meta(data.get('derived/p1/meta.json')).placeholder).toMatch(/^data:image\/webp;base64,/)
    expect(data.get('originals/p1')).toBe(original)
  })

  it('turns a sideways camera photo upright and drops its location and colour profile', async () => {
    const original = await sharp({
      create: { width: 600, height: 400, channels: 3, background: '#36c' },
    })
      .withIccProfile('p3')
      .withMetadata({ orientation: 6 })
      .withExifMerge({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '31/1 14/1 0/1' } })
      .jpeg()
      .toBuffer()
    const { store, data } = memoryStore({ 'originals/p1': original })

    await processUpload(store, 'p1')

    const output = await sharp(data.get('derived/p1/400.webp')).metadata()
    expect({ width: output.width, height: output.height }).toEqual({ width: 400, height: 600 })
    expect(output.exif).toBeUndefined()
    expect(output.space).toBe('srgb')
    expect(output.icc).toBeUndefined()
  })

  it.each([
    ['a renamed text file', Buffer.from('not a photo'), 'Only JPEG'],
    [
      'an iPhone HEIC photo',
      readFileSync(new URL('fixtures/iphone.heic', import.meta.url)),
      'HEIC',
    ],
  ])('refuses %s with a readable message and makes no sizes', async (_, original, words) => {
    const { store, data } = memoryStore({ 'originals/p1': original })

    expect(await processUpload(store, 'p1')).toBe('refused')

    expect(JSON.parse(String(data.get('derived/p1/error.json'))).en).toContain(words)
    expect(
      [...data.keys()].filter(
        (path) => path.startsWith('derived/p1/') && !path.endsWith('error.json'),
      ),
    ).toEqual([])
  })

  it('does nothing when the same photo arrives again', async () => {
    const { store, writes } = memoryStore({ 'originals/p1': await photo(800, 600) })
    await processUpload(store, 'p1')
    writes.length = 0

    expect(await processUpload(store, 'p1')).toBe('unchanged')
    expect(writes).toEqual([])
  })

  it('rotates then crops into the edited folder, leaving the original alone', async () => {
    const original = await sharp({
      create: { width: 40, height: 20, channels: 3, background: '#f00' },
    })
      .composite([
        {
          input: { create: { width: 20, height: 20, channels: 3, background: '#00f' } },
          left: 20,
          top: 0,
        },
      ])
      .png()
      .toBuffer()
    const { store, data } = memoryStore({ 'originals/p1': original })
    const edit = {
      id: 'p1',
      width: 40,
      height: 20,
      rotate: 90,
      crop: { x: 0, y: 20, width: 20, height: 20 },
    }

    expect(await processEdit(store, edit)).toBe('processed')

    const { data: pixels } = await sharp(data.get('derived/p1/90-0-20-20-20/20.webp'))
      .raw()
      .toBuffer({ resolveWithObject: true })
    const [red, , blue] = pixels
    expect(blue).toBeGreaterThan(200)
    expect(red).toBeLessThan(50)
    expect(data.get('originals/p1')).toBe(original)
  })

  it('refuses a crop outside the photo', async () => {
    const { store, writes } = memoryStore({ 'originals/p1': await photo(40, 20) })
    const edit = { id: 'p1', width: 40, height: 20, crop: { x: 30, y: 0, width: 20, height: 20 } }

    expect(await processEdit(store, edit)).toBe('refused')
    expect(writes).toEqual([])
  })
})
