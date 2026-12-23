import sharp from 'sharp'
import { PHOTO_SOURCES, type Photo } from './schema.ts'

export type PhotoSource = Photo['source']

export type Downloaded = Photo & { sha256: string; detail: string }

export const isDownloaded = (photo: Photo): photo is Downloaded =>
  photo.sha256 !== undefined && photo.detail !== undefined

const ASPECT = 0.04
const NEAR = 10
const SAME = 24

async function differenceHash(data: Buffer, side: number, normalise: boolean): Promise<string> {
  let image = sharp(data, { limitInputPixels: false }).autoOrient().greyscale()
  if (normalise) image = image.normalise()
  const { data: pixels } = await image
    .resize(side + 1, side, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true })
  let bits = 0n
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      const left = pixels[row * (side + 1) + column] ?? 0
      const right = pixels[row * (side + 1) + column + 1] ?? 0
      bits = (bits << 1n) | (left > right ? 1n : 0n)
    }
  }
  return bits.toString(16).padStart((side * side) / 4, '0')
}

export const fingerprint = (data: Buffer) => differenceHash(data, 8, false)
export const detail = (data: Buffer) => differenceHash(data, 16, true)

export async function dimensions(data: Buffer): Promise<{ width: number; height: number }> {
  const info = await sharp(data, { limitInputPixels: false }).metadata()
  return info.autoOrient
}

function distance(a: string, b: string): number {
  let bits = BigInt(`0x${a}`) ^ BigInt(`0x${b}`)
  let count = 0
  while (bits > 0n) {
    count += Number(bits & 1n)
    bits >>= 1n
  }
  return count
}

const aspect = (a: Photo, b: Photo) => Math.abs(Math.log(a.width / a.height / (b.width / b.height)))

export function best<T extends Photo>(copies: readonly T[]): T {
  return [...copies].sort(
    (a, b) =>
      b.width * b.height - a.width * a.height ||
      PHOTO_SOURCES.indexOf(a.source) - PHOTO_SOURCES.indexOf(b.source) ||
      (a.url < b.url ? -1 : 1),
  )[0]
}

export function candidates(photo: Photo, all: readonly Photo[]): Photo[] {
  return all.filter(
    (other) =>
      other.url === photo.url ||
      (aspect(photo, other) < ASPECT && distance(photo.fingerprint, other.fingerprint) <= NEAR),
  )
}

export function copiesOf(photo: Downloaded, pool: readonly Downloaded[]): Downloaded[] {
  return pool.filter(
    (other) =>
      other.sha256 === photo.sha256 ||
      (aspect(photo, other) < ASPECT && distance(photo.detail, other.detail) <= SAME),
  )
}

export interface Shot {
  width: number
  height: number
  grey: string
  frame: string
  bars: boolean
  colour: [number, number, number]
}

const SHOT_SIDE = 128
const PROBE = 32
const CROPS = Array.from({ length: 11 }, (_, step) => 1 + step / 20)
const COARSE_PROBE = 12
const COARSE_CROPS = [1, 1.25, 1.5]
const UNLIKE = 0.6
const SHOT_ASPECT = 0.45
const SAME_SHOT = 0.88
const DARK = 40
const BLACK = 12
const BARRED = 0.97
const TINT = 0.06
const DIMMED = 0.6

const thumbnail = async (image: Buffer, width: number, height: number) =>
  (
    await sharp(image)
      .greyscale()
      .resize(SHOT_SIDE, Math.max(4, Math.round((SHOT_SIDE * height) / width)), { fit: 'fill' })
      .raw()
      .toBuffer()
  ).toString('base64')

export async function shot(data: Buffer): Promise<Shot> {
  const preview = await sharp(data, { limitInputPixels: false })
    .autoOrient()
    .resize({ width: 640, height: 640, fit: 'inside' })
    .toBuffer({ resolveWithObject: true })
  const { width, height } = await dimensions(data)
  const trim = (threshold: number) =>
    sharp(preview.data)
      .trim({ background: '#000000', threshold })
      .toBuffer({ resolveWithObject: true })
      .catch(() => preview)
  const [trimmed, framed] = await Promise.all([trim(DARK), trim(BLACK)])
  const bars =
    framed.info.width * framed.info.height < preview.info.width * preview.info.height * BARRED
  const [red, green, blue] = (await sharp(trimmed.data).removeAlpha().stats()).channels.map(
    ({ mean }) => Math.round(mean * 10) / 10,
  )
  const scale = width / preview.info.width
  const inner = {
    width: Math.min(width, Math.round(trimmed.info.width * scale)),
    height: Math.min(height, Math.round(trimmed.info.height * scale)),
  }
  return {
    ...inner,
    grey: await thumbnail(trimmed.data, inner.width, inner.height),
    frame: await thumbnail(framed.data, framed.info.width, framed.info.height),
    bars,
    colour: [red, green, blue],
  }
}

interface Grid {
  width: number
  height: number
  values: Float64Array
}

const grids = new WeakMap<Shot, Grid>()
const gridOf = (shot: Shot): Grid => {
  const known = grids.get(shot)
  if (known) return known
  const values = Float64Array.from(Buffer.from(shot.grey, 'base64'))
  const grid = { width: SHOT_SIDE, height: values.length / SHOT_SIDE, values }
  grids.set(shot, grid)
  return grid
}

function scaled(grid: Grid, width: number, height: number): Grid {
  const values = new Float64Array(width * height)
  for (let y = 0; y < height; y++) {
    const top = Math.floor((y * grid.height) / height)
    const bottom = Math.max(top + 1, Math.floor(((y + 1) * grid.height) / height))
    for (let x = 0; x < width; x++) {
      const left = Math.floor((x * grid.width) / width)
      const right = Math.max(left + 1, Math.floor(((x + 1) * grid.width) / width))
      let sum = 0
      for (let row = top; row < bottom; row++)
        for (let column = left; column < right; column++)
          sum += grid.values[row * grid.width + column] ?? 0
      values[y * width + x] = sum / ((bottom - top) * (right - left))
    }
  }
  return { width, height, values }
}

function bestOverlap(scene: Grid, probe: Grid): number {
  const count = probe.width * probe.height
  const mean = probe.values.reduce((sum, value) => sum + value, 0) / count
  const centred = probe.values.map((value) => value - mean)
  const spread = centred.reduce((sum, value) => sum + value * value, 0)
  let best = -1
  for (let top = 0; top + probe.height <= scene.height; top++) {
    for (let left = 0; left + probe.width <= scene.width; left++) {
      let total = 0
      for (let y = 0; y < probe.height; y++)
        for (let x = 0; x < probe.width; x++)
          total += scene.values[(top + y) * scene.width + left + x] ?? 0
      const sceneMean = total / count
      let sceneSpread = 0
      let product = 0
      for (let y = 0; y < probe.height; y++) {
        for (let x = 0; x < probe.width; x++) {
          const value = (scene.values[(top + y) * scene.width + left + x] ?? 0) - sceneMean
          sceneSpread += value * value
          product += value * (centred[y * probe.width + x] ?? 0)
        }
      }
      best = Math.max(best, product / Math.sqrt(sceneSpread * spread + 1e-9))
    }
  }
  return best
}

interface Overlap {
  score: number
  shows: number
}

function overlap(a: Shot, b: Shot, width: number, crops: readonly number[]): Overlap {
  let best: Overlap = { score: -1, shows: 1 }
  for (const [outer, inner, flipped] of [
    [gridOf(a), gridOf(b), false],
    [gridOf(b), gridOf(a), true],
  ] as const) {
    const probe = scaled(
      inner,
      width,
      Math.max(4, Math.round((width * inner.height) / inner.width)),
    )
    const cover = Math.max(probe.width / outer.width, probe.height / outer.height)
    for (const crop of crops) {
      const scene = scaled(
        outer,
        Math.round(outer.width * cover * crop),
        Math.round(outer.height * cover * crop),
      )
      if (scene.width < probe.width || scene.height < probe.height) continue
      const score = bestOverlap(scene, probe)
      const part = (probe.width * probe.height) / (scene.width * scene.height)
      if (score > best.score) best = { score, shows: flipped ? 1 / part : part }
    }
  }
  return best
}

function similarity(a: Shot, b: Shot): number {
  const coarse = overlap(a, b, COARSE_PROBE, COARSE_CROPS).score
  return coarse < UNLIKE ? coarse : overlap(a, b, PROBE, CROPS).score
}

export const relit = (a: Shot, b: Shot) => {
  const [first, second] = [a.colour, b.colour].map((colour) =>
    colour.reduce((sum, value) => sum + value, 1),
  ) as [number, number]
  const tint = Math.max(
    ...a.colour.map((value, channel) =>
      Math.abs(value / first - (b.colour[channel] ?? 0) / second),
    ),
  )
  return tint > TINT || Math.min(first, second) / Math.max(first, second) < DIMMED
}

export const sameShot = (a: Shot, b: Shot) =>
  Math.abs(Math.log(a.width / a.height / (b.width / b.height))) <= SHOT_ASPECT &&
  !relit(a, b) &&
  similarity(a, b) >= SAME_SHOT

export const shows = (a: Shot, b: Shot) =>
  overlap({ ...a, grey: a.frame }, { ...b, grey: b.frame }, PROBE, CROPS).shows
