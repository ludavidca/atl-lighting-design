import type { Page } from '@playwright/test'

export const OUT = 'cubic-bezier(0.2,0.7,0.2,1)'
export const SOFT = 'cubic-bezier(0.4,0,0.2,1)'

export interface Motion {
  target: string
  pseudo: string | null
  property: string
  duration: number
  delay: number
  easing: string
  start: number
  from: string | null
  to: string | null
}

declare global {
  interface Window {
    __motion?: {
      seen: WeakSet<Animation>
      list: Motion[]
      origin: number
      stop: boolean
      look: () => void
    }
    __motionHooked?: boolean
  }
}

function install() {
  const tidy = (s: string) => s.replace(/\s+/g, '')
  const describe = (node: Element | null) => {
    if (!node) return ''
    const classes = [...node.classList].map((c) => `.${c}`).join('')
    return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${classes}`
  }
  const state = {
    seen: new WeakSet<Animation>(),
    list: [] as Motion[],
    origin: 0,
    stop: false,
    look: (): void => undefined,
  }
  window.__motion = state
  const look = () => {
    for (const animation of document.getAnimations()) {
      if (state.seen.has(animation) || animation.playState === 'paused') continue
      state.seen.add(animation)
      const effect = animation.effect as KeyframeEffect | null
      if (!effect) continue
      const timing = effect.getTiming()
      const frames = effect.getKeyframes()
      const transition = animation as Animation & { transitionProperty?: string }
      const css = animation as Animation & { animationName?: string }
      const animated = Object.keys(frames[0] ?? {})
        .filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k))
        .sort((a, b) => Number(a === 'opacity') - Number(b === 'opacity') || a.localeCompare(b))
      const property = transition.transitionProperty ?? css.animationName ?? animated.join(',')
      const keyed = transition.transitionProperty ?? animated.at(0) ?? ''
      const value = (frame: Keyframe | undefined) => {
        const v = frame?.[keyed.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())]
        return typeof v === 'string' || typeof v === 'number' ? String(v) : null
      }
      const own = timing.easing ?? 'linear'
      const easing = own !== 'linear' ? own : (frames[0]?.easing ?? 'linear')
      state.list.push({
        target: describe(effect.target),
        pseudo: effect.pseudoElement,
        property,
        duration: Number(timing.duration) || 0,
        delay: timing.delay ?? 0,
        easing: tidy(easing),
        start:
          (typeof animation.startTime === 'number' ? animation.startTime : performance.now()) -
          state.origin,
        from: value(frames[0]),
        to: value(frames.at(-1)),
      })
    }
    if (!state.stop) requestAnimationFrame(look)
  }
  state.look = look
  if (!window.__motionHooked) {
    window.__motionHooked = true
    const lookNow = () => {
      const current = window.__motion
      if (current && !current.stop) current.look()
    }
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')?.value as (
      this: Element,
      ...args: Parameters<Element['animate']>
    ) => Animation
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      const animation = original.apply(this, args)
      queueMicrotask(lookNow)
      return animation
    }
    const startTransition = document.startViewTransition.bind(document)
    document.startViewTransition = (update?: ViewTransitionUpdateCallback) => {
      const transition = startTransition(update)
      void transition.ready.then(lookNow, () => undefined)
      return transition
    }
    for (const type of ['animationstart', 'transitionrun', 'transitionstart'])
      document.addEventListener(type, lookNow, true)
  }
  state.origin = performance.now()
  requestAnimationFrame(look)
}

export async function watchMotion(page: Page) {
  await page.evaluate(install)
}

export async function watchMotionFromLoad(page: Page) {
  await page.addInitScript(install)
}

export async function settled(page: Page) {
  await page.evaluate(async () => {
    const running = () =>
      document
        .getAnimations()
        .filter(
          (a) =>
            a.playState !== 'paused' &&
            a.playState !== 'finished' &&
            a.effect?.getComputedTiming().endTime !== Infinity,
        )
    for (let list = running(); list.length; list = running()) {
      await Promise.allSettled(list.map((a) => a.finished))
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  })
}

export async function motions(page: Page): Promise<Motion[]> {
  return page.evaluate(() => {
    const state = window.__motion
    if (!state) return []
    state.stop = true
    return state.list
  })
}

export async function recordMotion(page: Page, act: () => Promise<unknown>) {
  await watchMotion(page)
  await act()
  await settled(page)
  return motions(page)
}

export const find = (list: Motion[], target: RegExp | string, property: string) =>
  list.filter(
    (m) =>
      (typeof target === 'string'
        ? m.target.includes(target) || m.pseudo?.includes(target)
        : target.test(`${m.target}${m.pseudo ?? ''}`)) && m.property.split(',').includes(property),
  )
