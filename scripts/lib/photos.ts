import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { z } from 'zod'
import type { Image } from '../../shared/schema/content.ts'
import { rotatedSize } from '../../shared/schema/photo-sizes.ts'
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

  const missing = new Set<string>()
  if (source.kind === 'store') {
    const queue = [...folders].filter(([folder, { image }]) => !isCached(folder, image))
    await Promise.all(
      Array.from({ length: DOWNLOADS }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [folder, { image }] = next
          const files = await download(source.store, folder, photoFiles(image))
          if (!files) missing.add(folder)
          for (const [name, data] of files ?? []) save(join(cache, folder, name), data)
          result.downloaded += files?.length ?? 0
        }
      }),
    )
  }

  for (const [folder, reference] of folders) {
    const names = photoFiles(reference.image)
    const cached = join(cache, folder)
    if (missing.has(folder)) {
      result.missing.push(reference)
      continue
    }
    mkdirSync(join(out, folder), { recursive: true })
    for (const name of names) {
      const [from, to] = [join(cached, name), join(out, folder, name)]
      if (name === 'meta.json') writeFileSync(to, publicMeta(readFileSync(from, 'utf8')))
      else copyFileSync(from, to)
    }
  }
  return result
}

const storedMeta = z.record(z.string(), z.unknown())

function publicMeta(text: string) {
  const { source: _, ...meta } = storedMeta.parse(JSON.parse(text))
  return JSON.stringify(meta)
}

const DOWNLOADS = 16

async function download(store: PhotoStore, folder: string, names: string[]) {
  const files = await Promise.all(
    names.map(async (name) => [name, await store.read(`derived/${folder}/${name}`)] as const),
  )
  return files.every((file): file is [string, Buffer] => file[1] !== undefined) ? files : undefined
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
