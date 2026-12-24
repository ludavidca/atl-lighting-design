import { image as imageRules, type Image } from './content.ts'
import type { MessageKey } from './messages.ts'

export * from './photo-sizes.ts'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/tiff'] as const
export const MAX_PHOTO_BYTES = 30 * 1024 * 1024
export const MAX_DERIVED_BYTES = 800 * 1024

export type Edit = Pick<Image, 'rotate' | 'crop'>

export function uploadProblem(file: { type: string; size: number }): MessageKey | undefined {
  if (/^image\/hei[cf]/.test(file.type)) return 'photo-heic'
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'photo-type'
  if (file.size > MAX_PHOTO_BYTES) return 'photo-too-large'
  return undefined
}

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
