import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import sharp from 'sharp'
import type { UploadStore } from './upload-store.ts'

export interface Result {
  add: string[]
  changed: string[]
  same: string[]
  written: string[]
  kept: string[]
}

const NAME =
  /^(originals\/[A-Za-z0-9_-]{1,100}|derived\/[A-Za-z0-9_-]{1,100}\/[A-Za-z0-9_.-]{1,100})$/
const DERIVED: Partial<Record<string, string>> = {
  avif: 'image/avif',
  webp: 'image/webp',
  json: 'application/json',
}
const ORIGINAL = /^(jpeg|png|webp|tiff)$/

async function contentType(path: string, data: Buffer): Promise<string | undefined> {
  if (path.startsWith('derived/')) return DERIVED[path.split('.').pop() ?? '']
  const format = await sharp(data, { limitInputPixels: false })
    .metadata()
    .then(
      (meta) => meta.format,
      () => '',
    )
  return ORIGINAL.test(format) ? `image/${format}` : undefined
}

const derivedFirst = (a: string, b: string) =>
  Number(a.startsWith('originals/')) - Number(b.startsWith('originals/')) || (a < b ? -1 : 1)

export async function uploadPhotos(
  store: UploadStore,
  from: string,
  { apply, overwrite }: { apply: boolean; overwrite: boolean },
): Promise<Result> {
  const root = resolve(from)
  const paths = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort(derivedFirst)
  const badNames = paths.filter((path) => !NAME.test(path))
  if (badNames.length > 0) throw new Error(`Not a photo file name: ${badNames.join(', ')}`)

  const local = new Map<string, { md5: string; type: string }>()
  const badTypes: string[] = []
  for (const path of paths) {
    const data = readFileSync(join(root, path))
    const type = await contentType(path, data)
    if (type) local.set(path, { md5: createHash('md5').update(data).digest('base64'), type })
    else badTypes.push(path)
  }
  if (badTypes.length > 0)
    throw new Error(`Not an AVIF, WebP, JSON or photo file: ${badTypes.join(', ')}`)

  const remote = new Map(
    [...(await store.list('derived/')), ...(await store.list('originals/'))].map((file) => [
      file.name,
      file,
    ]),
  )
  const result: Result = { add: [], changed: [], same: [], written: [], kept: [] }
  for (const [path, { md5 }] of local) {
    const there = remote.get(path)
    if (!there) result.add.push(path)
    else if (there.md5 === md5) result.same.push(path)
    else result.changed.push(path)
  }
  if (!apply) return result

  const targets = [
    ...result.add.map((path) => [path, '0'] as const),
    ...(overwrite
      ? result.changed.map((path) => [path, remote.get(path)?.generation ?? ''] as const)
      : []),
  ].sort(([a], [b]) => derivedFirst(a, b))
  for (const [path, generation] of targets) {
    const data = readFileSync(join(root, path))
    const outcome = await store.write(path, data, local.get(path)?.type ?? '', generation)
    result[outcome === 'written' ? 'written' : 'kept'].push(path)
  }
  return result
}
