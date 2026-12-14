import { createHash } from 'node:crypto'
import { image as imageRules, type Image } from '../../../shared/schema/content.ts'
import { MESSAGES, type MessageKey } from '../../../shared/schema/messages.ts'
import { MAX_PHOTO_BYTES, photoFolder, type Edit } from '../../../shared/schema/photos.ts'
import { inspect, render, type Meta } from './resize.ts'
import type { PhotoStore } from './store.ts'

export type Outcome = 'processed' | 'unchanged' | 'refused' | 'missing'

export interface StoredMeta extends Meta {
  source: string
}

const json = (value: unknown) => Buffer.from(JSON.stringify(value))

export const ORIGINAL = /^originals\/([A-Za-z0-9_-]{1,100})$/

export function processUpload(store: PhotoStore, id: string): Promise<Outcome> {
  return run(store, id, id, {})
}

export function processEdit(store: PhotoStore, input: unknown): Promise<Outcome> {
  const parsed = imageRules.safeParse(input)
  if (!parsed.success) return Promise.resolve('refused')
  const image: Image = parsed.data
  return run(store, image.id, photoFolder(image), image, image)
}

async function run(
  store: PhotoStore,
  id: string,
  folder: string,
  edit: Edit,
  expected?: Image,
): Promise<Outcome> {
  const original = await store.read(`originals/${id}`)
  if (!original) return 'missing'
  const source = createHash('sha256').update(original).digest('hex')
  const errorFile = `derived/${id}/error.json`
  const refuse = async (message: MessageKey): Promise<Outcome> => {
    await store.write(errorFile, json(MESSAGES[message]), 'application/json')
    return 'refused'
  }

  const previous = await store.read(`derived/${folder}/meta.json`)
  if (previous && (JSON.parse(previous.toString()) as StoredMeta).source === source) {
    return 'unchanged'
  }

  if (original.length > MAX_PHOTO_BYTES) return refuse('photo-too-large')
  const inspection = await inspect(original)
  if (inspection.kind === 'refused') return refuse(inspection.message)
  if (expected && (expected.width !== inspection.width || expected.height !== inspection.height)) {
    return 'refused'
  }

  let rendered: Awaited<ReturnType<typeof render>>
  try {
    rendered = await render(original, edit)
  } catch {
    return refuse('photo-damaged')
  }
  for (const file of rendered.files) {
    await store.write(`derived/${folder}/${file.name}`, file.data, file.contentType)
  }
  await store.write(
    `derived/${folder}/meta.json`,
    json({ ...rendered.meta, source }),
    'application/json',
  )
  await store.remove(errorFile)
  return 'processed'
}
