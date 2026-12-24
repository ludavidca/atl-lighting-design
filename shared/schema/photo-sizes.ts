import type { Image } from './content.ts'

interface Size {
  width: number
  height: number
  rotate?: 90 | 180 | 270
}

export function rotatedSize({ width, height, rotate }: Size): Size {
  return rotate === 90 || rotate === 270 ? { width: height, height: width } : { width, height }
}

const PHOTO_WIDTHS = [480, 960, 1600, 2560] as const
export const LARGEST_PHOTO_WIDTH = Math.max(...PHOTO_WIDTHS)
export const PHOTO_FORMATS = ['avif', 'webp'] as const
export type PhotoFormat = (typeof PHOTO_FORMATS)[number]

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
