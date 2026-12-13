import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { image as imageRules, type Image } from '../../shared/schema/content.ts'
import { editedSize, photoFolder, photoWidths, PHOTO_FORMATS } from '../../shared/schema/photos.ts'
import { blank, render } from '../../functions/src/photos/resize.ts'
import type { PhotoStore } from '../../functions/src/photos/store.ts'

export interface Reference {
  file: string
  image: Image
}

export function referencedImages(files: Readonly<Record<string, string>>): Reference[] {
  const found: Reference[] = []
  const visit = (file: string, value: unknown) => {
    if (typeof value !== 'object' || value === null) return
    const image = imageRules.safeParse(value)
    if (image.success) found.push({ file, image: image.data })
    else for (const child of Object.values(value)) visit(file, child)
  }
  for (const [file, text] of Object.entries(files)) {
    if (file.endsWith('.json')) visit(file, JSON.parse(text))
  }
  return found
}

export function photoFiles(image: Image): string[] {
  const widths = photoWidths(editedSize(image).width)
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

  for (const [folder, reference] of folders) {
    const names = photoFiles(reference.image)
    const cached = join(cache, folder)
    if (!names.every((name) => existsSync(join(cached, name)))) {
      const files =
        source.kind === 'store'
          ? await download(source.store, folder, names)
          : await sample(reference.image)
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

async function sample(image: Image): Promise<[string, Buffer][]> {
  const shade = createHash('sha256').update(image.id).digest('hex').slice(0, 6)
  const original = await blank(image.width, image.height, `#${shade}`)
  const { files, meta } = await render(original, image)
  return [
    ...files.map(({ name, data }): [string, Buffer] => [name, data]),
    ['meta.json', Buffer.from(JSON.stringify(meta))],
  ]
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
