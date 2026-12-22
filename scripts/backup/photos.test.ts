import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { backupOriginals, restoreOriginal, type OriginalStore } from './photos.ts'

const bytes = (seed: number) =>
  Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * seed) % 256))

function setUp(seeds: Record<string, number>) {
  const live = new Map<string, { data: Buffer; type: string }>(
    Object.entries(seeds).map(([id, seed]) => [id, { data: bytes(seed), type: 'image/png' }]),
  )
  const unreachable = new Set<string>()
  const store: OriginalStore = {
    list: () => Promise.resolve([...live].map(([id, { type }]) => ({ id, type }))),
    read: (id) => {
      const photo = live.get(id)
      return photo && !unreachable.has(id)
        ? Promise.resolve(photo.data)
        : Promise.reject(new Error('timed out'))
    },
    create: (id, data, type) => {
      if (live.has(id)) return Promise.resolve('already-there')
      live.set(id, { data, type })
      return Promise.resolve('restored')
    },
  }
  return { live, store, unreachable, folder: mkdtempSync(join(tmpdir(), 'atl-backup-')) }
}

describe('photo backup', () => {
  it('T016-1 a restored photo matches the original exactly', async () => {
    const { live, store, folder } = setUp({ a1: 7 })
    await backupOriginals(store, folder)
    live.delete('a1')

    expect(await restoreOriginal(store, folder, 'a1')).toBe('restored')
    expect(live.get('a1')).toEqual({ data: bytes(7), type: 'image/png' })
  })

  it('T016-3 skips photos it has and reports the ones it could not copy', async () => {
    const { store, unreachable, folder } = setUp({ a1: 3, b2: 5, c3: 9 })
    unreachable.add('c3')
    expect(await backupOriginals(store, folder)).toEqual({
      copied: ['a1', 'b2'],
      skipped: 0,
      failed: [{ id: 'c3', reason: 'timed out' }],
    })

    unreachable.clear()
    expect(await backupOriginals(store, folder)).toEqual({ copied: ['c3'], skipped: 2, failed: [] })
  })

  it('never restores a damaged copy, and the next backup replaces it', async () => {
    const { live, store, folder } = setUp({ a1: 3 })
    await backupOriginals(store, folder)
    writeFileSync(join(folder, 'a1'), 'damaged')

    expect(await restoreOriginal(store, folder, 'a1')).toBe('damaged')
    expect((await backupOriginals(store, folder)).copied).toEqual(['a1'])
    expect(readFileSync(join(folder, 'a1'))).toEqual(live.get('a1')?.data)
  })

  it('reports a damaged copy of a photo that is no longer in Storage', async () => {
    const { live, store, folder } = setUp({ a1: 3, b2: 5 })
    await backupOriginals(store, folder)
    live.clear()
    writeFileSync(join(folder, 'a1'), 'damaged')

    const { failed } = await backupOriginals(store, folder)
    expect(failed.map(({ id }) => id)).toEqual(['a1'])
  })

  it('carries on past a copy it cannot read', async () => {
    const { live, store, folder } = setUp({ a1: 3 })
    await backupOriginals(store, folder)
    rmSync(join(folder, 'a1'))
    mkdirSync(join(folder, 'a1'))
    live.delete('a1')
    live.set('b2', { data: bytes(5), type: 'image/png' })

    const { copied, failed } = await backupOriginals(store, folder)
    expect(copied).toEqual(['b2'])
    expect(failed.map(({ id }) => id)).toEqual(['a1'])
  })

  it('copies a photo again when its copy cannot be read', async () => {
    const { store, folder } = setUp({ a1: 3 })
    await backupOriginals(store, folder)
    chmodSync(join(folder, 'a1'), 0o000)

    expect((await backupOriginals(store, folder)).copied).toEqual(['a1'])
    expect(readFileSync(join(folder, 'a1'))).toEqual(bytes(3))
  })

  it('says when a listed copy has gone missing', async () => {
    const { store, folder } = setUp({ a1: 3 })
    await backupOriginals(store, folder)
    rmSync(join(folder, 'a1'))
    expect(await restoreOriginal(store, folder, 'a1')).toBe('missing')
  })

  it.each([
    ['a1', 'already-there'],
    ['zz', 'not-in-backup'],
    ['../a1', 'not-in-backup'],
  ])('leaves Storage alone when asked to restore %s', async (id, outcome) => {
    const { store, folder } = setUp({ a1: 3 })
    await backupOriginals(store, folder)
    expect(await restoreOriginal(store, folder, id)).toBe(outcome)
  })
})
