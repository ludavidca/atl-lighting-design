import type { Ref } from 'vue'

export type SceneState = 'new' | 'armed' | 'played'
export type SceneAction = 'arm' | 'finish' | 'play' | 'none'

interface Box {
  top: number
  bottom: number
}

const OUT = 'cubic-bezier(.2,.7,.2,1)'
const SOFT = 'cubic-bezier(.4,0,.2,1)'
const LINE = 0.94
const STAGGER_CAP = 300

export function sceneAction(
  state: SceneState,
  box: Box,
  viewport: number,
  line: number,
  atEnd: boolean,
): SceneAction {
  if (box.top >= viewport) return state === 'armed' ? 'none' : 'arm'
  if (box.bottom <= 0) return state === 'armed' ? 'finish' : 'none'
  if (state === 'new') return 'finish'
  if (state !== 'armed') return 'none'
  const met = atEnd || (box.top < viewport * line && box.bottom > viewport * (1 - line))
  return met ? 'play' : 'none'
}

type Step = [Element, Keyframe[], KeyframeAnimationOptions]

const rise = (n: Element, delay = 0, start = 0): Step => [
  n,
  [
    { opacity: start, transform: 'translateY(14px)' },
    { opacity: 1, transform: 'none' },
  ],
  { duration: 640, delay },
]

const draw = (n: Element, delay = 0): Step => [
  n,
  [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
  { duration: 900, delay, easing: SOFT, pseudoElement: '::before' },
]

const fade = (
  n: Element,
  from: number,
  to: number,
  duration: number,
  delay = 0,
  fill: FillMode = 'backwards',
): Step => [n, [{ opacity: from }, { opacity: to }], { duration, delay, easing: SOFT, fill }]

function lampsFor(el: HTMLElement) {
  const kept = el.querySelector('[data-lamps]')
  if (kept) return kept
  const img = el.querySelector('img')
  if (!img) return null
  const lamps = img.cloneNode(false) as HTMLImageElement
  lamps.removeAttribute('loading')
  lamps.alt = ''
  lamps.setAttribute('aria-hidden', 'true')
  lamps.dataset.lamps = ''
  img.after(lamps)
  return lamps
}

const BUILDS: Record<string, (el: HTMLElement, added: Element[]) => Step[]> = {
  rise: (el) => [rise(el, Number(el.dataset.arriveDelay ?? 0))],
  lamps: (el, added) => {
    const lamps = lampsFor(el)
    if (!lamps) return []
    if (!added.includes(lamps)) added.push(lamps)
    return [fade(lamps, 1, 0, 1600, 160, 'both')]
  },
  shades: (el) =>
    [...el.querySelectorAll('[data-shade]')].map((n, i) => {
      const [node, frames, options] = fade(n, 1, 0, 900, i * 260)
      return [node, frames, { ...options, pseudoElement: '::after' }]
    }),
  rule: (el) => [draw(el), ...[...el.children].map((n, i) => rise(n, 120 + i * 80))],
  figures: (el) => [draw(el), ...[...el.children].map((n, i) => rise(n, 120 + i * 120, 0.15))],
  dim: (el) => [fade(el, 0.12, 1, 1200)],
}

interface Scene {
  el: HTMLElement
  line: number
  stagger: number
  state: SceneState
  anims: Animation[]
}

export function useArrivals(root: Ref<HTMLElement | null>) {
  let stop = () => {}

  onMounted(() => {
    const page = root.value
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!page || still.matches) return
    const added: Element[] = []
    const scenes: Scene[] = [...page.querySelectorAll<HTMLElement>('[data-arrive]')].map((el) => ({
      el,
      line: Number(el.dataset.arriveLine ?? LINE),
      stagger: Number(el.dataset.arriveStagger ?? 0),
      state: 'new',
      anims: [],
    }))

    const arm = (scene: Scene) => {
      scene.anims.forEach((a) => {
        a.cancel()
      })
      const build = BUILDS[scene.el.dataset.arrive ?? ''] ?? (() => [])
      scene.anims = build(scene.el, added).map(([node, frames, options]) => {
        const a = node.animate(frames, { easing: OUT, fill: 'backwards', ...options })
        a.pause()
        a.currentTime = 0
        return a
      })
      scene.state = 'armed'
    }

    let queued = 0
    const check = () => {
      queued = 0
      const h = window.innerHeight
      const atEnd = window.scrollY + h >= document.documentElement.scrollHeight - 2
      let turn = 0
      scenes.forEach((scene) => {
        const action = sceneAction(
          scene.state,
          scene.el.getBoundingClientRect(),
          h,
          scene.line,
          atEnd,
        )
        if (action === 'arm') arm(scene)
        if (action === 'finish') {
          scene.anims.forEach((a) => {
            a.finish()
          })
          scene.state = 'played'
        }
        if (action !== 'play') return
        const wait = scene.stagger ? Math.min(turn++ * scene.stagger, STAGGER_CAP) : 0
        scene.anims.forEach((a) => {
          if (wait && a.effect)
            a.effect.updateTiming({ delay: (a.effect.getTiming().delay ?? 0) + wait })
          a.play()
        })
        scene.state = 'played'
      })
    }
    const later = () => {
      if (!queued) queued = requestAnimationFrame(check)
    }
    const finishAll = () => {
      scenes.splice(0).forEach((scene) => {
        scene.anims.forEach((a) => {
          a.cancel()
        })
      })
      added.splice(0).forEach((n) => {
        n.remove()
      })
    }
    window.addEventListener('scroll', later, { passive: true, capture: true })
    window.addEventListener('resize', later)
    window.addEventListener('beforeprint', finishAll)
    still.addEventListener('change', finishAll)
    check()
    stop = () => {
      cancelAnimationFrame(queued)
      finishAll()
      window.removeEventListener('scroll', later, { capture: true })
      window.removeEventListener('resize', later)
      window.removeEventListener('beforeprint', finishAll)
      still.removeEventListener('change', finishAll)
    }
  })
  onBeforeUnmount(() => {
    stop()
  })
}
