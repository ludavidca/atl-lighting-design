import type { Ref } from 'vue'
import {
  assistDistance,
  backstopOpacity,
  GUARD_START,
  headerWords,
  inBand,
  mayReturn,
  nextGuard,
  roomNeeded,
  textReach,
  type GuardBox,
  type GuardState,
  type GuardWords,
} from './headerGuard'
import type { HeaderState } from './useHeaderScroll'

const SETTLE = 100
const ACTIVE_FOR = 700
const GLIDE_MS = 220

function wordRects(header: Element): GuardBox[] {
  const rects: GuardBox[] = []
  const range = document.createRange()
  for (const el of header.querySelectorAll('.nav a, .language')) {
    range.selectNodeContents(el)
    rects.push(...range.getClientRects())
  }
  for (const el of header.querySelectorAll('.logo img, .search-slot svg, .burger i')) {
    rects.push(el.getBoundingClientRect())
  }
  return rects
}

function pageText(): Text[] {
  const found: Text[] = []
  for (const root of document.querySelectorAll('.site-main, .site-footer')) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
    })
    while (walker.nextNode()) found.push(walker.currentNode as Text)
  }
  return found
}

function linesNear(nodes: Text[], from: number, to: number): { el: HTMLElement; box: GuardBox }[] {
  const lines: { el: HTMLElement; box: GuardBox }[] = []
  const range = document.createRange()
  for (const node of nodes) {
    const el = node.parentElement
    if (!el) continue
    const outer = el.getBoundingClientRect()
    if (outer.width === 0 || outer.bottom < from || outer.top > to) continue
    range.selectNodeContents(node)
    for (const box of range.getClientRects()) {
      if (box.width > 0 && box.bottom > from && box.top < to) lines.push({ el, box })
    }
  }
  return lines
}

export function useHeaderGuard(header: Ref<HeaderState>) {
  const guard = ref<GuardState>(GUARD_START)
  let nodes: Text[] = []
  let stale = true
  let speed = 0
  let lastY = 0
  let scrolledY = 0
  let lastT = 0
  let activeUntil = 0
  let frameId = 0
  let upFrom: number | null = null
  let lastInput: 'wheel' | 'touch' | 'other' = 'other'
  let touching = false
  let assisting = false
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  let glideId = 0
  const faded = new Set<HTMLElement>()
  const reduced = import.meta.client ? matchMedia('(prefers-reduced-motion: reduce)') : null

  const bar = () => document.querySelector('.site > .site-header')
  const words = (): GuardWords | null => {
    const el = bar()
    return el ? headerWords(wordRects(el)) : null
  }
  let runSpent = false
  const upRun = () => (upFrom === null || runSpent ? 0 : upFrom - scrollY)

  const roomClear = (w: GuardWords, extraUp: number) => {
    const room = roomNeeded(bar()?.getBoundingClientRect().height ?? 0, innerHeight)
    const lines = linesNear(nodes, w.top - room - extraUp, w.line + room).map((l) => l.box)
    return inBand(w, lines, room - extraUp, room + extraUp).length === 0
  }

  const fade = (w: GuardWords) => {
    const opacity = Number(getComputedStyle(bar() as Element).opacity)
    const tops = new Map<HTMLElement, number>()
    if (opacity > 0) {
      for (const { el, box } of linesNear(nodes, w.top - 40, w.line)) {
        if (inBand(w, [box], 0, 40).length)
          tops.set(el, Math.min(tops.get(el) ?? Infinity, box.top))
      }
    }
    for (const el of faded) if (!tops.has(el)) tops.set(el, Infinity)
    for (const [el, top] of tops) {
      const value = backstopOpacity(top, w, opacity)
      el.style.opacity = value < 1 ? String(value) : ''
      if (value < 1) faded.add(el)
      else faded.delete(el)
    }
  }

  const frame = (now: number) => {
    frameId = 0
    if (stale) {
      nodes = pageText()
      stale = false
    }
    if (lastT) {
      const step = (scrollY - lastY) / Math.max(1, now - lastT)
      speed = Math.abs(step) > Math.abs(speed) ? step : 0.7 * speed + 0.3 * step
    }
    lastY = scrollY
    lastT = now
    const w = words()
    if (w) {
      const reach = textReach(guard.value.guard, speed)
      const lines = linesNear(nodes, w.top - reach.above, w.line + reach.below).map((l) => l.box)
      const under = inBand(w, lines, reach.below, reach.above).length > 0
      const returnable =
        !under && guard.value.guard === 'text' && mayReturn(scrollY, upRun(), roomClear(w, 0))
      const next = nextGuard(guard.value, under, returnable, now)
      if (next.guard === 'text' && guard.value.guard === 'clear' && upFrom !== null) runSpent = true
      guard.value = next
      fade(w)
    }
    if (now < activeUntil || guard.value.clearSince || faded.size || Math.abs(speed) > 0.01)
      schedule()
  }

  function schedule() {
    frameId ||= requestAnimationFrame(frame)
  }
  const wake = () => {
    activeUntil = performance.now() + ACTIVE_FOR
    schedule()
  }

  const stopAssist = () => {
    clearTimeout(settleTimer)
    if (!assisting) return
    assisting = false
    cancelAnimationFrame(glideId)
  }

  const glide = (need: number) => {
    const from = scrollY
    const length = GLIDE_MS + need
    const start = performance.now()
    assisting = true
    const step = (now: number) => {
      if (!assisting) return
      const t = Math.min(1, (now - start) / length)
      scrollTo({ top: from - need * (1 - (1 - t) ** 3), behavior: 'instant' })
      if (t < 1) glideId = requestAnimationFrame(step)
      else assisting = false
    }
    glideId = requestAnimationFrame(step)
  }

  const assist = () => {
    if (guard.value.guard !== 'text' || touching || upFrom === null) return
    if (lastInput === 'other' || header.value.visibility !== 'shown') return
    const w = words()
    if (!w) return
    const near = linesNear(nodes, w.top - 16, w.line).map((l) => l.box)
    const need = assistDistance(w, inBand(w, near, 0, 16), upRun())
    if (need === null || scrollY - need < 0) return
    const above = linesNear(nodes, w.top - need - 20, w.top).map((l) => l.box)
    if (inBand(w, above, 0, need + 20).length) return
    if (!mayReturn(scrollY - need, upRun() + need, roomClear(w, need))) return
    if (reduced?.matches) {
      scrollBy({ top: -need, behavior: 'instant' })
      return
    }
    glide(need)
  }

  const onScroll = () => {
    const dy = scrollY - scrolledY
    const from = scrolledY
    scrolledY = scrollY
    wake()
    if (assisting) return
    if (dy < 0 && upFrom === null) upFrom = from
    if (dy > 0) {
      upFrom = null
      runSpent = false
    }
    clearTimeout(settleTimer)
    if (dy < 0) settleTimer = setTimeout(assist, SETTLE)
  }
  const onWheel = () => {
    stopAssist()
    lastInput = 'wheel'
  }
  const onTouchStart = () => {
    stopAssist()
    touching = true
    lastInput = 'touch'
  }
  const onTouchEnd = () => (touching = false)
  const onOther = () => {
    stopAssist()
    lastInput = 'other'
    upFrom = null
  }
  const onChange = () => {
    stale = true
    wake()
  }

  let watcher: MutationObserver | undefined
  const stopPage = useNuxtApp().hook('page:finish', () => {
    onOther()
    onChange()
  })
  const OTHER = ['keydown', 'pointerdown', 'popstate', 'hashchange'] as const
  onMounted(() => {
    lastY = scrollY
    scrolledY = scrollY
    watcher = new MutationObserver(onChange)
    watcher.observe(document.body, { childList: true, subtree: true, characterData: true })
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onChange, { passive: true })
    addEventListener('wheel', onWheel, { passive: true })
    addEventListener('touchstart', onTouchStart, { passive: true })
    addEventListener('touchend', onTouchEnd, { passive: true })
    addEventListener('touchcancel', onTouchEnd, { passive: true })
    for (const type of OTHER) addEventListener(type, onOther)
    void document.fonts.ready.then(onChange)
    wake()
  })
  onBeforeUnmount(() => {
    watcher?.disconnect()
    removeEventListener('scroll', onScroll)
    removeEventListener('resize', onChange)
    removeEventListener('wheel', onWheel)
    removeEventListener('touchstart', onTouchStart)
    removeEventListener('touchend', onTouchEnd)
    removeEventListener('touchcancel', onTouchEnd)
    for (const type of OTHER) removeEventListener(type, onOther)
    stopPage()
    stopAssist()
    cancelAnimationFrame(frameId)
  })
  return computed(() => guard.value.guard)
}
