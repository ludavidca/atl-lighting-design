import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { processEdit, processUpload, type StoredMeta } from '../src/photos/process.ts'
import type { PhotoStore } from '../src/photos/store.ts'
import { MAX_PHOTO_BYTES } from '../../shared/schema/photos.ts'

function memoryStore(files: Record<string, Buffer> = {}) {
  const data = new Map(Object.entries(files))
  const writes: string[] = []
  const store: PhotoStore = {
    read: (path) => Promise.resolve(data.get(path)),
    write: (path, value) => {
      writes.push(path)
      data.set(path, value)
      return Promise.resolve()
    },
    list: (prefix) => Promise.resolve([...data.keys()].filter((path) => path.startsWith(prefix))),
    remove: (path) => {
      writes.push(path)
      data.delete(path)
      return Promise.resolve()
    },
  }
  return { store, data, writes }
}

const photo = (width: number, height: number, background = '#c84') =>
  sharp({ create: { width, height, channels: 3, background } })
    .jpeg()
    .toBuffer()

const noisy = (width: number, height: number, sigma = 40) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: '#000',
      noise: { type: 'gaussian', mean: 128, sigma },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer()

const sizeOf = async (data: Buffer | undefined) => {
  const { width, height, format } = await sharp(data).metadata()
  return { width, height, format }
}

const meta = (data: Buffer | undefined) => JSON.parse(String(data)) as StoredMeta

describe('photo processing', () => {
  it('makes AVIF and WebP at each width and meta.json, leaving the original alone', async () => {
    const original = await photo(3000, 2000)
    const { store, data } = memoryStore({ 'originals/p1': original })

    expect(await processUpload(store, 'p1')).toBe('processed')

    for (const width of [480, 960, 1600, 2560]) {
      expect(await sizeOf(data.get(`derived/p1/${width}.avif`))).toMatchObject({ width })
      expect(await sizeOf(data.get(`derived/p1/${width}.webp`))).toMatchObject({ width })
    }
    expect(meta(data.get('derived/p1/meta.json'))).toMatchObject({ width: 3000, height: 2000 })
    expect(meta(data.get('derived/p1/meta.json')).placeholder).toMatch(/^data:image\/webp;base64,/)
    expect(data.get('originals/p1')).toBe(original)
  })

  it('keeps the largest WebP under 800 KB by lowering its quality', async () => {
    const original = await noisy(2560, 1700, 12)
    const { store, data } = memoryStore({ 'originals/p1': original })

    await processUpload(store, 'p1')

    expect(data.get('derived/p1/2560.webp')?.length).toBeLessThan(800 * 1024)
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
    ['a renamed text file', () => Promise.resolve(Buffer.from('not a photo')), 'Only JPEG'],
    [
      'an iPhone HEIC photo',
      () => Promise.resolve(readFileSync(new URL('fixtures/iphone.heic', import.meta.url))),
      'HEIC',
    ],
    ['a half-uploaded JPEG', async () => (await noisy(400, 300)).subarray(0, 2000), 'damaged'],
    [
      'a 201 megapixel PNG',
      () =>
        sharp({
          create: { width: 15000, height: 13400, channels: 3, background: '#000' },
          limitInputPixels: false,
        })
          .png()
          .toBuffer(),
      '200 megapixels',
    ],
  ])('refuses %s with a readable message and makes no sizes', async (_, make, words) => {
    const { store, data } = memoryStore({ 'originals/p1': await make() })

    expect(await processUpload(store, 'p1')).toBe('refused')

    expect((JSON.parse(String(data.get('derived/p1/error.json'))) as { en: string }).en).toContain(
      words,
    )
    expect(
      [...data.keys()].filter(
        (path) => path.startsWith('derived/p1/') && !path.endsWith('error.json'),
      ),
    ).toEqual([])
  })

  it('clears an earlier refusal once the photo processes', async () => {
    const { store, data } = memoryStore({ 'originals/p1': Buffer.from('not a photo') })
    await processUpload(store, 'p1')
    data.set('originals/p1', await photo(800, 600))

    expect(await processUpload(store, 'p1')).toBe('processed')
    expect(data.has('derived/p1/error.json')).toBe(false)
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

  it('edits a JPEG without saving it again in between', async () => {
    const original = await noisy(64, 32)
    const crop = { left: 0, top: 10, width: 32, height: 40 }
    const { data: raw, info } = await sharp(original).raw().toBuffer({ resolveWithObject: true })
    const turned = await sharp(raw, { raw: info })
      .rotate(90)
      .raw()
      .toBuffer({ resolveWithObject: true })
    const expected = await sharp(turned.data, { raw: turned.info }).extract(crop).png().toBuffer()
    const { store, data } = memoryStore({ 'originals/p1': original, 'originals/p2': expected })
    const edit = {
      id: 'p1',
      width: 64,
      height: 32,
      rotate: 90,
      crop: { x: 0, y: 10, width: 32, height: 40 },
    }

    await processEdit(store, edit)
    await processUpload(store, 'p2')

    expect(data.get('derived/p1/90-0-10-32-40/32.webp')).toEqual(data.get('derived/p2/32.webp'))
  })

  it('refuses a crop outside the photo', async () => {
    const { store, writes } = memoryStore({ 'originals/p1': await photo(40, 20) })
    const edit = { id: 'p1', width: 40, height: 20, crop: { x: 30, y: 0, width: 20, height: 20 } }

    expect(await processEdit(store, edit)).toBe('refused')
    expect(writes).toEqual([])
  })

  it.each([
    ['a missing original', () => processUpload(memoryStore().store, 'p1'), 'missing'],
    [
      'an original over 30 MB',
      () =>
        processUpload(
          memoryStore({ 'originals/p1': Buffer.alloc(MAX_PHOTO_BYTES + 1) }).store,
          'p1',
        ),
      'refused',
    ],
    [
      'an edit for a photo of another size',
      async () =>
        processEdit(memoryStore({ 'originals/p1': await photo(40, 20) }).store, {
          id: 'p1',
          width: 80,
          height: 20,
        }),
      'refused',
    ],
  ])('answers %s with %s', async (_, act, outcome) => {
    expect(await act()).toBe(outcome)
  })
})
