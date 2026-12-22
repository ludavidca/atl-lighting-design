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
