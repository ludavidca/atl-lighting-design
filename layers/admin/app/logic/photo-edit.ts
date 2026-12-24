import type { Image } from '../../../../shared/schema/content'
import { rotatedSize } from '../../../../shared/schema/photo-sizes'
import type { Edit } from '../../../../shared/schema/photos'

type Turn = NonNullable<Image['rotate']>
const WHOLE = 0.995

const TURNS = [undefined, 90, 180, 270] as const

export const turned = (rotate: number | undefined, by: number): Turn | undefined =>
  TURNS[((Math.round(((rotate ?? 0) + by) / 90) % 4) + 4) % 4]

export function editFrom(
  crop: { x: number; y: number; width: number; height: number },
  rotate: number | undefined,
  photo: Image,
): Edit {
  const turn = turned(rotate, 0)
  const bounds = rotatedSize({ width: photo.width, height: photo.height, rotate: turn })
  const x = Math.max(0, Math.round(crop.x))
  const y = Math.max(0, Math.round(crop.y))
  const box = {
    x,
    y,
    width: Math.min(bounds.width - x, Math.round(crop.width)),
    height: Math.min(bounds.height - y, Math.round(crop.height)),
  }
  const whole = box.width >= bounds.width * WHOLE && box.height >= bounds.height * WHOLE
  return { ...(turn && { rotate: turn }), ...(!whole && { crop: box }) }
}

export const focusAt = (x: number, y: number) => ({
  x: Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000,
  y: Math.round(Math.min(1, Math.max(0, y)) * 1000) / 1000,
})
