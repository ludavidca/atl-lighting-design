import { image as imageRules, type Image } from './content.ts'
import type { MessageKey } from './messages.ts'

export * from './photo-sizes.ts'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/tiff'] as const
export const MAX_PHOTO_BYTES = 30 * 1024 * 1024
export const MAX_DERIVED_BYTES = 800 * 1024
export const MAX_PHOTO_PIXELS = 200_000_000

export type Edit = Pick<Image, 'rotate' | 'crop'>

export function uploadProblem(file: { type: string; size: number }): MessageKey | undefined {
  if (/^image\/hei[cf]/.test(file.type)) return 'photo-heic'
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'photo-type'
  if (file.size > MAX_PHOTO_BYTES) return 'photo-too-large'
  return undefined
}

const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length))

function headerSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length >= 24 && ascii(bytes, 1, 3) === 'PNG' && ascii(bytes, 12, 4) === 'IHDR') {
    return { width: view.getUint32(16), height: view.getUint32(20) }
  }
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    const chunk = ascii(bytes, 12, 4)
    if (chunk === 'VP8X') {
      const u24 = (at: number) => view.getUint16(at, true) + (view.getUint8(at + 2) << 16) + 1
      return { width: u24(24), height: u24(27) }
    }
    if (chunk === 'VP8L') {
      const bits = view.getUint32(21, true)
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
    }
    if (chunk === 'VP8 ') {
      return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff }
    }
    return undefined
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined
  let at = 2
  while (at + 9 <= bytes.length && bytes[at] === 0xff) {
    const marker = view.getUint8(at + 1)
    if (marker === 0xff) {
      at += 1
      continue
    }
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isFrame) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) }
    at += 2 + view.getUint16(at + 2)
  }
  return undefined
}

export function pixelProblem(bytes: Uint8Array): MessageKey | undefined {
  const size = headerSize(bytes)
  return size && size.width * size.height > MAX_PHOTO_PIXELS ? 'photo-pixels' : undefined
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
