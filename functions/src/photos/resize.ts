import sharp, { type Metadata } from 'sharp'
import type { MessageKey } from '../../../shared/schema/messages.ts'
import {
  photoWidths,
  PHOTO_FORMATS,
  LARGEST_PHOTO_WIDTH,
  MAX_PHOTO_PIXELS,
  type Edit,
} from '../../../shared/schema/photos.ts'

const AVIF_QUALITY = 60
const webpQuality = (width: number) => (width >= LARGEST_PHOTO_WIDTH ? 70 : 85)

const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'tiff'])
const PLACEHOLDER_WIDTH = 16

export interface Meta {
  width: number
  height: number
  placeholder: string
}

interface Rendered {
  files: { name: string; data: Buffer; contentType: string }[]
  meta: Meta
}

type Inspection =
  { kind: 'accepted'; width: number; height: number } | { kind: 'refused'; message: MessageKey }

sharp.concurrency(2)
sharp.cache(false)

export async function inspect(original: Buffer): Promise<Inspection> {
  let info: Metadata
  try {
    info = await sharp(original, { limitInputPixels: false }).metadata()
  } catch {
    return { kind: 'refused', message: 'photo-type' }
  }
  if (info.format === 'heif' && info.compression !== 'av1') {
    return { kind: 'refused', message: 'photo-heic' }
  }
  if (!ACCEPTED.has(info.format) || !info.width || !info.height) {
    return { kind: 'refused', message: 'photo-type' }
  }
  if (info.width * info.height > MAX_PHOTO_PIXELS)
    return { kind: 'refused', message: 'photo-pixels' }
  const { width, height } = info.autoOrient
  return { kind: 'accepted', width, height }
}

export async function render(original: Buffer, edit: Edit = {}): Promise<Rendered> {
  let upright = sharp(original, { limitInputPixels: MAX_PHOTO_PIXELS }).autoOrient()
  if (edit.rotate) upright = upright.rotate(edit.rotate)
  if (edit.crop) {
    const { x, y, width, height } = edit.crop
    upright = upright.extract({ left: x, top: y, width, height })
  }
  const { data, info } = await upright
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })
  const raw = {
    raw: { width: info.width, height: info.height, channels: info.channels },
    limitInputPixels: MAX_PHOTO_PIXELS,
  }

  const files: Rendered['files'] = []
  for (const width of photoWidths(info)) {
    for (const format of PHOTO_FORMATS) {
      const resized = sharp(data, raw).resize({ width })
      const encoded =
        format === 'avif'
          ? resized.avif({ quality: AVIF_QUALITY })
          : resized.webp({ quality: webpQuality(width) })
      files.push({
        name: `${String(width)}.${format}`,
        data: await encoded.toBuffer(),
        contentType: `image/${format}`,
      })
    }
  }
  const tiny = await sharp(data, raw)
    .resize({ width: PLACEHOLDER_WIDTH })
    .blur(1)
    .webp({ quality: 40 })
    .toBuffer()
  return {
    files,
    meta: {
      width: info.width,
      height: info.height,
      placeholder: `data:image/webp;base64,${tiny.toString('base64')}`,
    },
  }
}

export function blank(width: number, height: number, background: string): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer()
}
