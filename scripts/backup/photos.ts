import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ORIGINAL } from '../../functions/src/photos/process.ts'
import type { PhotoStore } from '../../functions/src/photos/store.ts'

export interface BackupResult {
  copied: string[]
  skipped: number
  failed: { id: string; reason: string }[]
}

export type RestoreOutcome = 'restored' | 'already-there' | 'not-in-backup'

const idOf = (path: string) => ORIGINAL.exec(path)?.[1]

export async function backupOriginals(store: PhotoStore, folder: string): Promise<BackupResult> {
  mkdirSync(folder, { recursive: true })
  const result: BackupResult = { copied: [], skipped: 0, failed: [] }
  for (const path of await store.list('originals/')) {
    const id = idOf(path)
    if (!id) continue
    const target = join(folder, id)
    if (existsSync(target)) {
      result.skipped += 1
      continue
    }
    try {
      const data = await store.read(path)
      if (!data) throw new Error('gone from Storage')
      writeFileSync(`${target}.part`, data)
      renameSync(`${target}.part`, target)
      result.copied.push(id)
    } catch (error) {
      result.failed.push({ id, reason: error instanceof Error ? error.message : String(error) })
    }
  }
  return result
}

export async function restoreOriginal(
  store: PhotoStore,
  folder: string,
  id: string,
): Promise<RestoreOutcome> {
  const path = `originals/${id}`
  if (!idOf(path) || !existsSync(join(folder, id))) return 'not-in-backup'
  if (await store.read(path)) return 'already-there'
  await store.write(path, readFileSync(join(folder, id)), 'application/octet-stream')
  return 'restored'
}
