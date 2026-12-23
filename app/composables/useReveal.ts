import type { Ref } from 'vue'
import { isLanguageSwitch } from './useSiteNav'

const REVEAL = {
  text: { duration: 640, delay: 80 },
  photo: { duration: 960 },
} as const

const STAGGER = 80
const OUT = 'cubic-bezier(.2,.7,.2,1)'
const SOFT = 'cubic-bezier(.4,0,.2,1)'

interface Box {
  top: number
  bottom: number
  height: number
}

export interface RevealStep {
  index: number
  delay: number
}

export function revealPlan(boxes: Box[], viewportHeight: number): RevealStep[] {
  return boxes
    .map((box, index) => ({ box, index }))
    .filter(({ box }) => box.height > 0 && box.bottom > 0 && box.top < viewportHeight)
    .map(({ index }, order) => ({ index, delay: Math.min(order, 3) * STAGGER + STAGGER }))
}

function animatePart(part: HTMLElement, isUnit: boolean, delay: number) {
  const photo = part.matches('img, [data-reveal-photo]')
  const from = { opacity: getComputedStyle(part).opacity }
  const animation = photo
    ? part.animate([from, { opacity: 1 }], {
        duration: REVEAL.photo.duration,
        delay,
        easing: SOFT,
        fill: 'backwards',
      })
    : part.animate([from, { opacity: 1 }], {
        duration: REVEAL.text.duration,
        delay: delay + (isUnit ? 0 : REVEAL.text.delay),
        easing: OUT,
        fill: 'backwards',
      })
  const img = part instanceof HTMLImageElement ? part : part.querySelector('img')
  if (photo && img && !img.complete) {
    animation.pause()
    const go = () => {
      if (animation.playState === 'paused') animation.play()
    }
    const skip = () => {
      if (animation.playState === 'paused') animation.finish()
    }
    img.addEventListener('load', go, { once: true })
    img.addEventListener('error', skip, { once: true })
  }
  return animation
}

function reveal(page: HTMLElement) {
  const units = [...page.querySelectorAll<HTMLElement>('[data-reveal]')]
  const plan = revealPlan(
    units.map((unit) => unit.getBoundingClientRect()),
    window.innerHeight,
  )
  return plan.flatMap(({ index, delay }) => {
    const unit = units[index]
    if (!unit) return []
    const parts =
      unit.dataset.reveal === 'self' ? [unit] : [...unit.children].map((n) => n as HTMLElement)
    return parts.map((part) => animatePart(part, part === unit, delay))
  })
}

export function useReveal(root: Ref<HTMLElement | null>) {
  const route = useRoute()
  const router = useRouter()
  let animations: Animation[] = []
  let motion: MediaQueryList | undefined
  const stop = () => {
    animations.forEach((animation) => {
      animation.cancel()
    })
    animations = []
  }
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)')

  onMounted(() => {
    const page = root.value
    if (!page) return
    const from = router.options.history.state.back
    const carried = document.documentElement.classList.contains('vt-page')
    const relang = isLanguageSwitch(typeof from === 'string' ? from : '', route.path)
    if (!still().matches && !carried && !relang) animations = reveal(page)
    page.dataset.revealed = ''
    motion = still()
    motion.addEventListener('change', stop, { once: true })
    window.addEventListener('beforeprint', stop, { once: true })
  })
  onBeforeUnmount(() => {
    stop()
    motion?.removeEventListener('change', stop)
    window.removeEventListener('beforeprint', stop)
  })
}
