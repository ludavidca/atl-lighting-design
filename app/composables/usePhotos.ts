import type { Ref } from 'vue'
import type { Image } from '../../shared/schema/content'
import { photoFolder } from '../../shared/schema/photo-sizes'
import {
  nearBottom,
  photoSources,
  swipeStep,
  type Frame,
  type PhotoSources,
  type Step,
} from './photos'

export function preparePhoto(
  image: Image,
  sizes: string,
  sources: PhotoSources = photoSources(image),
): Promise<void> {
  const { avif, webp, fallback } = sources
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

const LEAVE_DELAY = 300

export function useThumbnails(frameOf: () => Frame | undefined, band?: number) {
  const near = ref(false)
  const wanted = ref(false)
  let leaving: ReturnType<typeof setTimeout> | undefined

  const want = () => {
    wanted.value = true
  }
  const set = (on: boolean) => {
    clearTimeout(leaving)
    if (on) {
      near.value = true
      want()
    } else if (near.value) {
      leaving = setTimeout(() => {
        near.value = false
      }, LEAVE_DELAY)
    }
  }
  const onPointer = (event: PointerEvent) => {
    const frame = frameOf()
    if (event.pointerType !== 'mouse' || !frame) return
    const inRow = event.target instanceof Element && !!event.target.closest('.thumbs')
    set(inRow || nearBottom({ x: event.clientX, y: event.clientY }, frame, band))
  }
  onBeforeUnmount(() => {
    clearTimeout(leaving)
  })
  return {
    near,
    wanted,
    want,
    onPointer,
    onLeave: () => {
      set(false)
    },
  }
}

const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.02

export function useSwipe(step: (by: Step) => void, turned: () => boolean = () => false) {
  let start: { x: number; y: number } | undefined
  const onTouchStart = (event: TouchEvent) => {
    const point = event.touches[0]
    start = event.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : undefined
  }
  const onTouchEnd = (event: TouchEvent) => {
    const point = event.changedTouches[0]
    const from = start
    start = undefined
    if (!from || !point || zoomed()) return
    const by = swipeStep({ x: point.clientX - from.x, y: point.clientY - from.y }, turned())
    if (by) step(by)
  }
  const onTouchMove = (event: TouchEvent) => {
    if (event.touches.length > 1) start = undefined
    else if (event.cancelable && !zoomed()) event.preventDefault()
  }
  return { onTouchStart, onTouchEnd, onTouchMove }
}
