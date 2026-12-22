import type { Ref } from 'vue'

type SceneState = 'new' | 'armed' | 'played'
type SceneAction = 'arm' | 'finish' | 'play' | 'keep'

interface Place {
  top: number
  bottom: number
}

export interface SceneView {
  height: number
  atEnd: boolean
}

export function sceneStep(
  state: SceneState,
  box: Place,
  line: number,
  view: SceneView,
): { state: SceneState; action: SceneAction } {
  if (box.top >= view.height)
    return state === 'armed' ? { state, action: 'keep' } : { state: 'armed', action: 'arm' }
  if (box.bottom <= 0)
    return state === 'armed' ? { state: 'played', action: 'finish' } : { state, action: 'keep' }
  if (state === 'new') return { state: 'played', action: 'keep' }
  const met = view.atEnd || (box.top < view.height * line && box.bottom > view.height * (1 - line))
  if (state !== 'armed' || !met) return { state, action: 'keep' }
  return { state: 'played', action: 'play' }
}

const OUT = 'cubic-bezier(.2,.7,.2,1)'
const SOFT = 'cubic-bezier(.4,0,.2,1)'

type Step = [Element, Keyframe[], KeyframeAnimationOptions]

const LINE = { pseudoElement: '::before' }

interface Scene {
  el: Element
  line: number
  stagger: number
  build: () => Step[]
  anims: Animation[]
  state: SceneState
}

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
  { duration: 900, delay, easing: SOFT, ...LINE },
]
const fade = (n: Element, from: number, to: number, duration: number, delay = 0): Step => [
  n,
  [{ opacity: from }, { opacity: to }],
  { duration, delay, easing: SOFT },
]

function scenesIn(root: HTMLElement): Scene[] {
  const all = (selector: string) => [...root.querySelectorAll(selector)]
  const scenes: Scene[] = []
  const scene = (el: Element | null, line: number, build: () => Step[], stagger = 0) => {
    if (el) scenes.push({ el, line, stagger, build, anims: [], state: 'new' })
  }
  all('.company > *').forEach((n, i) => {
    scene(n, 0.94, () => [rise(n, i * 90)])
  })
  const band = root.querySelector('.band')
  const lamps = root.querySelector('.band-lamps')
  if (band && lamps) scene(band, 0.94, () => [fade(lamps, 1, 0, 1600, 160)])
  all(':scope > section > h2').forEach((h) => {
    scene(h, 0.94, () => [rise(h)])
  })
  const shades = all('[data-shade]')
  const art = root.querySelector('.values-art')
  if (art) scene(art, 0.85, () => shades.map((n, i) => fade(n, 1, 0, 900, i * 260)))
  all('.values li').forEach((item) => {
    scene(
      item,
      0.94,
      () => [draw(item), ...[...item.children].map((n, i) => rise(n, 120 + i * 80))],
      150,
    )
  })
  const team = root.querySelector('.designers figure img')
  if (team) scene(team, 0.9, () => [fade(team, 0.12, 1, 1200)])
  all('.designers .lead > *').forEach((n) => {
    scene(n, 0.94, () => [rise(n)], 80)
  })
  const figures = root.querySelector('.figures')
  if (figures) {
    const cells = [...figures.children]
    scene(figures, 0.94, () => [
      draw(figures),
      ...cells.map((c, i) => rise(c, 120 + i * 120, 0.15)),
    ])
  }
  return scenes
}

export function useCompanyScenes(root: Ref<HTMLElement | null>) {
  let scenes: Scene[] = []
  let queued = false
  let motion: MediaQueryList | undefined

  const arm = (s: Scene) => {
    s.anims.forEach((a) => {
      a.cancel()
    })
    s.anims = s.build().map(([node, frames, options]) => {
      const a = node.animate(frames, { easing: OUT, fill: 'backwards', ...options })
      a.pause()
      a.currentTime = 0
      return a
    })
  }
  const check = () => {
    queued = false
    const view = {
      height: window.innerHeight,
      atEnd: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2,
    }
    let turn = 0
    scenes.forEach((s) => {
      const next = sceneStep(s.state, s.el.getBoundingClientRect(), s.line, view)
      s.state = next.state
      if (next.action === 'arm') arm(s)
      if (next.action === 'finish')
        s.anims.forEach((a) => {
          a.finish()
        })
      if (next.action !== 'play') return
      const wait = s.stagger ? Math.min(turn++ * s.stagger, 300) : 0
      s.anims.forEach((a) => {
        if (wait) a.effect?.updateTiming({ delay: (a.effect.getTiming().delay ?? 0) + wait })
        a.play()
      })
    })
  }
  const later = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(check)
  }
  const stop = () => {
    scenes.forEach((s) => {
      s.anims.forEach((a) => {
        a.cancel()
      })
    })
    scenes = []
    root.value?.querySelector('.band-lamps')?.remove()
  }

  onMounted(() => {
    const el = root.value
    motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!el || motion.matches) {
      el?.querySelector('.band-lamps')?.remove()
      return
    }
    scenes = scenesIn(el)
    const lamps = el.querySelector<HTMLElement>('.band-lamps')
    const band = el.querySelector('.band')
    if (lamps && band && band.getBoundingClientRect().top < window.innerHeight)
      lamps.style.opacity = '0'
    window.addEventListener('scroll', later, { passive: true, capture: true })
    window.addEventListener('resize', later)
    window.addEventListener('beforeprint', stop)
    motion.addEventListener('change', stop)
    check()
  })
  onBeforeUnmount(() => {
    stop()
    window.removeEventListener('scroll', later, { capture: true })
    window.removeEventListener('resize', later)
    window.removeEventListener('beforeprint', stop)
    motion?.removeEventListener('change', stop)
  })
}
