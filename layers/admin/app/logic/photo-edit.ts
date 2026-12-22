import { rotatedSize, type Image } from '../../../../shared/schema/content'
import type { Edit } from '../../../../shared/schema/photos'

export interface CropperData {
  x: number
  y: number
  width: number
  height: number
  rotate: number
}

type Turn = NonNullable<Image['rotate']>
const WHOLE = 0.995

export function toCropper(crop: NonNullable<Image['crop']>, photo: Image, shownWidth: number) {
  const scale = shownWidth / photo.width
  return {
    x: crop.x * scale,
    y: crop.y * scale,
    width: crop.width * scale,
    height: crop.height * scale,
  }
}

export function fromCropper(data: CropperData, photo: Image, shownWidth: number): Edit {
  const rotate = (((data.rotate % 360) + 360) % 360 || undefined) as Turn | undefined
  const bounds = rotatedSize({ width: photo.width, height: photo.height, rotate })
  const scale = photo.width / shownWidth
  const x = Math.max(0, Math.round(data.x * scale))
  const y = Math.max(0, Math.round(data.y * scale))
  const crop = {
    x,
    y,
    width: Math.min(bounds.width - x, Math.round(data.width * scale)),
    height: Math.min(bounds.height - y, Math.round(data.height * scale)),
  }
  const whole = crop.width >= bounds.width * WHOLE && crop.height >= bounds.height * WHOLE
  return { ...(rotate && { rotate }), ...(!whole && { crop }) }
}

export const focusAt = (x: number, y: number) => ({
  x: Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000,
  y: Math.round(Math.min(1, Math.max(0, y)) * 1000) / 1000,
})
