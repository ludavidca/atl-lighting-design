import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { PhotoStore } from '../../functions/src/photos/store.ts'
import { fetchPhotos, photoFiles, referencedImages } from './photos.ts'

const used = { id: 'used', width: 1200, height: 800 }
const content = {
  'projects/a.json': JSON.stringify({ slug: 'a', cover: used, images: [{ ...used, rotate: 90 }] }),
}

function fakeStore(ids: string[]) {
  const reads: string[] = []
  const store: PhotoStore = {
    read: async (path) => {
      reads.push(path)
      return ids.includes(path.split('/')[1]!) ? Buffer.from('x') : undefined
    },
    write: async () => undefined,
    remove: async () => undefined,
    list: async () => [],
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

  it('downloads only referenced photos, and nothing on the next build', async () => {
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
})
