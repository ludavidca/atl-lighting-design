import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'

export interface OriginalStore {
  list(): Promise<{ id: string; type: string }[]>
  read(id: string): Promise<Buffer>
  create(id: string, data: Buffer, type: string): Promise<'restored' | 'already-there'>
}

export interface BackupResult {
  copied: string[]
  skipped: number
  failed: { id: string; reason: string }[]
}

export type RestoreOutcome = 'restored' | 'already-there' | 'not-in-backup' | 'missing' | 'damaged'

const ID = /^[A-Za-z0-9_-]{1,100}$/
const LIST = 'checksums.json'
const LOST =
  'The copy is damaged, missing or unreadable, and the photo is no longer in Storage / 备份已损坏、丢失或无法读取，存储里也没有这张照片了'
const checksums = z.record(z.string(), z.object({ sha256: z.string(), type: z.string() }))
type Checksums = Partial<z.infer<typeof checksums>>

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex')

function save(path: string, data: Buffer | string) {
  writeFileSync(`${path}.part`, data)
  renameSync(`${path}.part`, path)
}

function readChecksums(folder: string): Checksums {
  const path = join(folder, LIST)
  return existsSync(path) ? checksums.parse(JSON.parse(readFileSync(path, 'utf8'))) : {}
}

function isIntact(path: string, sum: string) {
  try {
    return sha256(readFileSync(path)) === sum
  } catch {
    return false
  }
}

export async function backupOriginals(store: OriginalStore, folder: string): Promise<BackupResult> {
  mkdirSync(folder, { recursive: true })
  const known = readChecksums(folder)
  const result: BackupResult = { copied: [], skipped: 0, failed: [] }
  const stored = await store.list()
  const inStorage = new Set(stored.map(({ id }) => id))
  for (const [id, copy] of Object.entries(known)) {
    if (copy && !inStorage.has(id) && !isIntact(join(folder, id), copy.sha256)) {
      result.failed.push({ id, reason: LOST })
    }
  }
  for (const { id, type } of stored) {
    if (!ID.test(id)) continue
    const target = join(folder, id)
    const sum = known[id]?.sha256
    if (sum && isIntact(target, sum)) {
      result.skipped += 1
      continue
    }
    try {
      const data = await store.read(id)
      save(target, data)
      known[id] = { sha256: sha256(data), type }
      save(join(folder, LIST), JSON.stringify(known, null, 2))
      result.copied.push(id)
    } catch (error) {
      result.failed.push({ id, reason: error instanceof Error ? error.message : String(error) })
    }
  }
  return result
}

export async function restoreOriginal(
  store: OriginalStore,
  folder: string,
  id: string,
): Promise<RestoreOutcome> {
  const known = readChecksums(folder)[id]
  const path = join(folder, id)
  if (!ID.test(id) || !known) return 'not-in-backup'
  if (!existsSync(path)) return 'missing'
  const data = readFileSync(path)
  if (sha256(data) !== known.sha256) return 'damaged'
  return store.create(id, data, known.type)
}
