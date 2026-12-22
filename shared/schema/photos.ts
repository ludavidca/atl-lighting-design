import { image as imageRules, rotatedSize, type Image } from './content.ts'
import type { MessageKey } from './messages.ts'

const PHOTO_WIDTHS = [480, 960, 1600, 2560] as const
export const LARGEST_PHOTO_WIDTH = Math.max(...PHOTO_WIDTHS)
export const PHOTO_FORMATS = ['avif', 'webp'] as const
export type PhotoFormat = (typeof PHOTO_FORMATS)[number]

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/tiff'] as const
export const MAX_PHOTO_BYTES = 30 * 1024 * 1024
export const MAX_DERIVED_BYTES = 800 * 1024

export type Edit = Pick<Image, 'rotate' | 'crop'>
type Shape = Pick<Image, 'width' | 'height' | 'rotate' | 'crop'>

export function editedSize(image: Shape): { width: number; height: number } {
  const { width, height } = image.crop ?? rotatedSize(image)
  return { width, height }
}

export function photoFolder(image: Image): string {
  const { id, rotate, crop } = image
  if (!rotate && !crop) return id
  const box = crop ?? { x: 0, y: 0, ...rotatedSize(image) }
  return `${id}/${[rotate ?? 0, box.x, box.y, box.width, box.height].join('-')}`
}

export function photoWidths(image: Shape): number[] {
  const { width } = editedSize(image)
  const below = PHOTO_WIDTHS.filter((size) => size < width)
  return width <= LARGEST_PHOTO_WIDTH ? [...below, width] : below
}

export function photoPath(image: Image, width: number, format: PhotoFormat): string {
  return `/photos/${photoFolder(image)}/${String(width)}.${format}`
}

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
