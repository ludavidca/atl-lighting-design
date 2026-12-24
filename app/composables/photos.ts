import type { InjectionKey } from 'vue'
import type { Image } from '../../shared/schema/content'
import {
  editedSize,
  photoPath,
  photoWidths,
  type PhotoFormat,
} from '../../shared/schema/photo-sizes'

export const READY_CAP = 2000
export const FULL_SCREEN_BAND = 120
const FALLBACK_WIDTH = 960
const SWIPE = 40
const NEAR_FIFTH = 0.2
const NEAR_MIN = 116

export interface PhotoSources {
  avif: string
  webp: string
  fallback: string
}

export const PHOTO_SOURCES: InjectionKey<(image: Image) => PhotoSources> = Symbol('photo-sources')

export function photoSources(image: Image): PhotoSources {
  const widths = photoWidths(image)
  const set = (format: PhotoFormat) =>
    widths.map((width) => `${photoPath(image, width, format)} ${String(width)}w`).join(', ')
  const fallback =
    widths.filter((width) => width <= FALLBACK_WIDTH).at(-1) ?? widths[0] ?? FALLBACK_WIDTH
  return { avif: set('avif'), webp: set('webp'), fallback: photoPath(image, fallback, 'webp') }
}

export function focusPosition(image: Image): string {
  const { x, y } = image.focus ?? { x: 0.5, y: 0.5 }
  return `${String(Math.round(x * 100))}% ${String(Math.round(y * 100))}%`
}

export function stepIndex(current: number, step: number, count: number): number {
  if (count < 2) return current
  return (((current + step) % count) + count) % count
}

export function withNeighbours(kept: readonly number[], index: number, count: number): number[] {
  const around = [-1, 0, 1].map((step) => stepIndex(index, step, count))
  return [...new Set([...kept, ...around])].sort((a, b) => a - b)
}

export interface Point {
  x: number
  y: number
}

export interface Frame {
  left: number
  right: number
  bottom: number
  height: number
}

export function nearBottom(
  pointer: Point,
  frame: Frame,
  band = Math.max(NEAR_MIN, frame.height * NEAR_FIFTH),
): boolean {
  return (
    pointer.x >= frame.left &&
    pointer.x <= frame.right &&
    pointer.y <= frame.bottom &&
    pointer.y >= frame.bottom - band
  )
}

export type Step = -1 | 0 | 1

export function swipeStep(moved: Point, turned = false): Step {
  const along = turned ? moved.y : moved.x
  const across = turned ? moved.x : moved.y
  if (Math.abs(along) <= SWIPE || Math.abs(along) < Math.abs(across)) return 0
  return along < 0 ? 1 : -1
}

export async function readyWithin(loads: Promise<unknown>[], cap: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    Promise.allSettled(loads),
    new Promise((resolve) => (timer = setTimeout(resolve, cap))),
  ])
  clearTimeout(timer)
}

export type Sideways = 'upright' | 'turned' | 'locked'

export interface ScreenShape {
  portrait: boolean
  short: boolean
  touch: boolean
}

export interface SidewaysView {
  offerTurn: boolean
  wide: boolean
  turnLabel: 'gallery.viewSideways' | 'gallery.viewUpright'
}

function isLandscape(image: Image): boolean {
  const { width, height } = editedSize(image)
  return width > height
}

export function sidewaysView(state: Sideways, screen: ScreenShape, photo: Image): SidewaysView {
  return {
    offerTurn: state !== 'upright' || (screen.touch && screen.portrait && isLandscape(photo)),
    wide: state === 'turned' || (!screen.portrait && screen.short),
    turnLabel: state === 'upright' ? 'gallery.viewSideways' : 'gallery.viewUpright',
  }
}

export function sidewaysAfterResize(state: Sideways, screen: ScreenShape): Sideways {
  return state === 'turned' && !screen.portrait ? 'upright' : state
}

export function sidewaysAfterToggle(state: Sideways, locked: boolean): Sideways {
  if (state !== 'upright') return 'upright'
  return locked ? 'locked' : 'turned'
}
