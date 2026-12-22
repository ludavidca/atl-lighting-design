import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { rotatedSize, type Image } from '../../shared/schema/content.ts'
import {
  photoFolder,
  photoWidths,
  PHOTO_FORMATS,
  type Reference,
} from '../../shared/schema/photos.ts'
import type { PhotoStore } from '../../functions/src/photos/store.ts'

export function photoFiles(image: Image): string[] {
  const widths = photoWidths(image)
  return [
    'meta.json',
    ...widths.flatMap((width) => PHOTO_FORMATS.map((format) => `${String(width)}.${format}`)),
  ]
}

export type Source = { kind: 'store'; store: PhotoStore } | { kind: 'samples' }

export interface Result {
  downloaded: number
  missing: Reference[]
}

export async function fetchPhotos(
  references: Reference[],
  source: Source,
  cache: string,
  out: string,
): Promise<Result> {
  const result: Result = { downloaded: 0, missing: [] }
  const folders = new Map(references.map((reference) => [photoFolder(reference.image), reference]))
  rmSync(out, { recursive: true, force: true })
  const isCached = (folder: string, image: Image) =>
    photoFiles(image).every((name) => existsSync(join(cache, folder, name)))

  if (source.kind === 'samples') {
    const queue = [...folders].filter(([folder, { image }]) => !isCached(folder, image))
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [folder, { image }] = next
          const files = await sample(image)
          for (const [name, data] of files) save(join(cache, folder, name), data)
          result.downloaded += files.length
        }
      }),
    )
  }

  for (const [folder, reference] of folders) {
    const names = photoFiles(reference.image)
    const cached = join(cache, folder)
    if (source.kind === 'store' && !isCached(folder, reference.image)) {
      const files = await download(source.store, folder, names)
      if (!files) {
        result.missing.push(reference)
        continue
      }
      for (const [name, data] of files) save(join(cached, name), data)
      result.downloaded += files.length
    }
    mkdirSync(join(out, folder), { recursive: true })
    for (const name of names) copyFileSync(join(cached, name), join(out, folder, name))
  }
  return result
}

async function download(store: PhotoStore, folder: string, names: string[]) {
  const files: [string, Buffer][] = []
  for (const name of names) {
    const data = await store.read(`derived/${folder}/${name}`)
    if (!data) return undefined
    files.push([name, data])
  }
  return files
}

export async function sample(image: Image): Promise<[string, Buffer][]> {
  const background = `#${createHash('sha256').update(image.id).digest('hex').slice(0, 6)}`
  const { width, height } = image.crop ?? rotatedSize(image)
  const solid = (size: number) =>
    sharp({
      create: {
        width: size,
        height: Math.max(1, Math.round((height * size) / width)),
        channels: 3,
        background,
      },
    })
  const files: [string, Buffer][] = []
  for (const size of photoWidths(image)) {
    for (const format of PHOTO_FORMATS) {
      const encoded =
        format === 'avif' ? solid(size).avif({ effort: 0 }) : solid(size).webp({ effort: 0 })
      files.push([`${String(size)}.${format}`, await encoded.toBuffer()])
    }
  }
  const placeholder = await solid(16).webp().toBuffer()
  const meta = {
    width,
    height,
    placeholder: `data:image/webp;base64,${placeholder.toString('base64')}`,
  }
  return [...files, ['meta.json', Buffer.from(JSON.stringify(meta))]]
}

export async function uploadedIds(store: PhotoStore): Promise<Set<string>> {
  const ready = /^derived\/([^/]+)\/meta\.json$/
  const paths = await store.list('derived/')
  return new Set(paths.flatMap((path) => ready.exec(path)?.[1] ?? []))
}

function save(path: string, data: Buffer) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
}
