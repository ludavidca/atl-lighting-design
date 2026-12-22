import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, describe, expect, it } from 'vitest'
import { blank, render } from '../../functions/src/photos/resize.ts'
import type { PhotoStore } from '../../functions/src/photos/store.ts'
import { referencedImages } from '../../shared/schema/photos.ts'
import { fetchPhotos, photoFiles, sample, uploadedIds } from './photos.ts'

const used = { id: 'used', width: 1200, height: 800 }
const content = {
  'projects/a.json': JSON.stringify({ slug: 'a', cover: used, images: [{ ...used, rotate: 90 }] }),
  'notes.txt': 'not content',
}

function fakeStore(ids: string[]) {
  const reads: string[] = []
  const store: PhotoStore = {
    read: (path) => {
      reads.push(path)
      if (!ids.includes(path.split('/')[1])) return Promise.resolve(undefined)
      const meta = { width: 1200, height: 800, placeholder: 'p', source: 'hash' }
      return Promise.resolve(Buffer.from(path.endsWith('meta.json') ? JSON.stringify(meta) : 'x'))
    },
    write: () => Promise.resolve(),
    remove: () => Promise.resolve(),
    list: () => Promise.resolve([]),
  }
  return { store, reads }
}

describe('build photo fetch', () => {
  let dir = ''
  const folders = () => {
    dir = mkdtempSync(join(tmpdir(), 'atl-photos-'))
    return { cache: join(dir, 'cache'), out: join(dir, 'out') }
  }
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('downloads only referenced photos, and nothing on the next build; meta leaves out the editor-only source', async () => {
    const { store, reads } = fakeStore(['used', 'unused'])
    const { cache, out } = folders()
    const references = referencedImages(content)

    const first = await fetchPhotos(references, { kind: 'store', store }, cache, out)
    expect(first).toEqual({ downloaded: 12, missing: [] })
    expect(reads.some((path) => path.includes('unused'))).toBe(false)

    reads.length = 0
    const second = await fetchPhotos(references, { kind: 'store', store }, cache, out)
    expect(second.downloaded).toBe(0)
    expect(reads).toEqual([])
    expect(readdirSync(join(out, 'used'))).toContain('1200.avif')
    expect(readdirSync(join(out, 'used/90-0-0-800-1200'))).toContain('800.webp')
    expect(JSON.parse(readFileSync(join(out, 'used/meta.json'), 'utf8'))).toEqual({
      width: 1200,
      height: 800,
      placeholder: 'p',
    })
  })

  it('reports a referenced photo that was never resized', async () => {
    const { store } = fakeStore([])
    const { cache, out } = folders()

    const result = await fetchPhotos(
      referencedImages(content),
      { kind: 'store', store },
      cache,
      out,
    )

    expect(result.missing.map(({ file, image }) => [file, image.id])).toContainEqual([
      'projects/a.json',
      'used',
    ])
  })

  it('makes sample photos at every size when there are no credentials', async () => {
    const { cache, out } = folders()

    await fetchPhotos(referencedImages(content), { kind: 'samples' }, cache, out)

    for (const name of photoFiles(used)) expect(existsSync(join(out, 'used', name))).toBe(true)
  })

  it('makes samples with the same files, sizes and meta as resizing a real photo, without a full-size image', async () => {
    const edited = {
      id: 'edited',
      width: 3000,
      height: 2001,
      rotate: 90 as const,
      crop: { x: 10, y: 20, width: 1900, height: 2700 },
    }
    const real = await render(await blank(3000, 2001, '#808080'), edited)
    const made = new Map(await sample(edited))
    const size = async (data: Buffer | undefined) => {
      const { width, height } = await sharp(data).metadata()
      return [width, height]
    }

    expect([...made.keys()].sort()).toEqual(photoFiles(edited).sort())
    for (const file of real.files)
      expect(await size(made.get(file.name))).toEqual(await size(file.data))
    expect(JSON.parse(String(made.get('meta.json')))).toMatchObject({ width: 1900, height: 2700 })
    expect(real.meta).toMatchObject({ width: 1900, height: 2700 })

    const huge = new Map(await sample({ id: 'huge', width: 30_000, height: 20_000 }))
    expect(await size(huge.get('2560.webp'))).toEqual([2560, 1707])
  })

  it('counts a photo as uploaded once its sizes are made', async () => {
    const listed = ['derived/a/meta.json', 'derived/a/480.webp', 'derived/b/error.json']
    const store = { ...fakeStore([]).store, list: () => Promise.resolve(listed) }
    expect(await uploadedIds(store)).toEqual(new Set(['a']))
  })
})
