import { rotatedSize, type Image } from './content.ts'

export function photoPath(image: Image, width: number, format: 'avif' | 'webp'): string {
  const { id, rotate, crop } = image
  const file = `${String(width)}.${format}`
  if (!rotate && !crop) return `/photos/${id}/${file}`
  const box = crop ?? { x: 0, y: 0, ...rotatedSize(image) }
  const edit = [rotate ?? 0, box.x, box.y, box.width, box.height].join('-')
  return `/photos/${id}/${edit}/${file}`
}
