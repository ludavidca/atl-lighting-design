import type { Ref } from 'vue'
import type { Image } from '../../shared/schema/content'
import { photoFolder, photoPath, photoWidths, type PhotoFormat } from '../../shared/schema/photos'

export const READY_CAP = 2000
const FALLBACK_WIDTH = 960
const SWIPE = 40
const NEAR_FIFTH = 0.2
const NEAR_MIN = 116

export interface PhotoSources {
  avif: string
  webp: string
  fallback: string
}

export function photoSources(image: Image): PhotoSources {
  const widths = photoWidths(image)
  const set = (format: PhotoFormat) =>
    widths.map((width) => `${photoPath(image, width, format)} ${String(width)}w`).join(', ')
  const fallback = widths.filter((width) => width <= FALLBACK_WIDTH).at(-1) ?? widths[0]!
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

interface Point {
  x: number
  y: number
}

interface Frame {
  left: number
  right: number
  bottom: number
  height: number
}

export function nearBottom(pointer: Point, frame: Frame): boolean {
  const band = Math.max(NEAR_MIN, frame.height * NEAR_FIFTH)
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
  if (Math.abs(along) < SWIPE || Math.abs(along) < Math.abs(across)) return 0
  return along < 0 ? 1 : -1
}

export async function readyWithin(loads: Promise<unknown>[], cap: number): Promise<void> {
  await Promise.race([
    Promise.allSettled(loads),
    new Promise((resolve) => setTimeout(resolve, cap)),
  ])
}

export function preparePhoto(image: Image, sizes: string): Promise<void> {
  const { avif, webp, fallback } = photoSources(image)
  const picture = document.createElement('picture')
  const source = document.createElement('source')
  source.type = 'image/avif'
  source.srcset = avif
  source.sizes = sizes
  const img = document.createElement('img')
  img.sizes = sizes
  img.srcset = webp
  img.src = fallback
  picture.append(source, img)
  return img.decode()
}

const metas = import.meta.server
  ? import.meta.glob<string>('../../public/photos/**/meta.json', { import: 'placeholder' })
  : {}

export function usePlaceholder(image: () => Image): Ref<string | undefined> {
  const folder = computed(() => photoFolder(image()))
  const { data } = useAsyncData(
    () => `photo:${folder.value}`,
    async () => (await metas[`../../public/photos/${folder.value}/meta.json`]?.()) ?? null,
  )
  return computed(() => data.value ?? undefined)
}

let watcher: IntersectionObserver | undefined
const seen = new WeakMap<Element, () => void>()

function nearbyWatcher(): IntersectionObserver {
  watcher ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        seen.get(entry.target)?.()
        watcher?.unobserve(entry.target)
      }
    },
    { rootMargin: '200% 0px' },
  )
  return watcher
}

export function useNearby(target: Ref<HTMLElement | null>): Ref<boolean> {
  const near = ref(false)
  onMounted(() => {
    const element = target.value
    if (!element) return
    seen.set(element, () => (near.value = true))
    nearbyWatcher().observe(element)
  })
  onBeforeUnmount(() => {
    if (target.value) watcher?.unobserve(target.value)
  })
  return near
}
