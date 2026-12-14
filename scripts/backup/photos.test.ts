import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PhotoStore } from '../../functions/src/photos/store.ts'
import { backupOriginals, restoreOriginal } from './photos.ts'

function memoryStore(files: Record<string, Buffer> = {}, broken: string[] = []) {
  const data = new Map(Object.entries(files))
  const store: PhotoStore = {
    read: (path) =>
      broken.includes(path)
        ? Promise.reject(new Error('timed out'))
        : Promise.resolve(data.get(path)),
    write: (path, value) => {
      data.set(path, value)
      return Promise.resolve()
    },
    list: (prefix) => Promise.resolve([...data.keys()].filter((path) => path.startsWith(prefix))),
    remove: (path) => {
      data.delete(path)
      return Promise.resolve()
    },
  }
  return { store, data }
}

const folder = () => mkdtempSync(join(tmpdir(), 'atl-backup-'))
const bytes = (seed: number) =>
  Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * seed) % 256))

describe('photo backup', () => {
  it('T016-1 a photo restored from the backup matches the original exactly', async () => {
    const original = bytes(7)
    const live = memoryStore({ 'originals/a1': original, 'derived/a1/meta.json': bytes(1) })
    const local = folder()

    await backupOriginals(live.store, local)
    live.data.delete('originals/a1')

    expect(await restoreOriginal(live.store, local, 'a1')).toBe('restored')
    expect(live.data.get('originals/a1')?.equals(original)).toBe(true)
    expect(readdirSync(local)).toEqual(['a1'])
  })

  it('T016-3 skips photos it already has and reports the ones it could not copy', async () => {
    const live = memoryStore(
      { 'originals/a1': bytes(3), 'originals/b2': bytes(5), 'originals/c3': bytes(9) },
      ['originals/c3'],
    )
    const local = folder()

    const first = await backupOriginals(live.store, local)
    expect(first.copied.sort()).toEqual(['a1', 'b2'])
    expect(first.failed).toEqual([{ id: 'c3', reason: 'timed out' }])
    expect(readdirSync(local).sort()).toEqual(['a1', 'b2'])

    const second = await backupOriginals(memoryStore(Object.fromEntries(live.data)).store, local)
    expect(second).toEqual({ copied: ['c3'], skipped: 2, failed: [] })
  })

  it('does not overwrite a photo that is still in Storage, or restore one it never saved', async () => {
    const live = memoryStore({ 'originals/a1': bytes(3) })
    const local = folder()
    await backupOriginals(live.store, local)

    expect(await restoreOriginal(live.store, local, 'a1')).toBe('already-there')
    expect(await restoreOriginal(live.store, local, 'zz')).toBe('not-in-backup')
    expect(await restoreOriginal(live.store, local, '../a1')).toBe('not-in-backup')
  })
})
