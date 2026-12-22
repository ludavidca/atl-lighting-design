export type CarryKind = 'vt-page' | 'vt-open' | 'vt-close'
export type CarryEnding = 'carry-new' | 'carry-old' | 'carry-lost' | 'plain'

const KINDS: CarryKind[] = ['vt-page', 'vt-open', 'vt-close']
const ENDINGS: CarryEnding[] = ['carry-new', 'carry-old', 'carry-lost']
const SETTLE = 70
const DECODE_CAP = 400

function decoded(img: HTMLImageElement | null) {
  if (!img || (img.complete && img.naturalWidth)) return Promise.resolve()
  return Promise.race([
    img.decode().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, DECODE_CAP)),
  ])
}

interface Size {
  width: number
  height: number
}

export interface Painted {
  width: number
  height: number
  left: number
  top: number
}

export function paintedBox(box: Size, natural: Size, at: [number, number]): Painted {
  const k = Math.min(box.width / natural.width, box.height / natural.height)
  const width = natural.width * k
  const height = natural.height * k
  return {
    width,
    height,
    left: (box.width - width) * at[0],
    top: (box.height - height) * at[1],
  }
}

const photoId = (src: string) => /\/photos\/([^/]+)\//.exec(src)?.[1] ?? src

export function samePhoto(a: string, b: string) {
  return photoId(a) === photoId(b)
}

export function carryEnding(move: {
  found: boolean
  fromWhole: boolean
  toWhole: boolean
  sameSource: boolean
}): CarryEnding {
  if (!move.found) return 'carry-lost'
  if (move.toWhole) return move.sameSource ? 'carry-new' : 'plain'
  return move.fromWhole ? 'carry-old' : 'plain'
}

export function motionOff() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function onScreen(el: Element) {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight
}

export function canCarry(from: HTMLImageElement | null): from is HTMLImageElement {
  return !!from && 'startViewTransition' in document && !motionOff() && onScreen(from)
}

type Restore = () => void

function keepStyle(el: HTMLElement, restores: Restore[]) {
  const style = el.getAttribute('style')
  restores.push(() => {
    if (style === null) el.removeAttribute('style')
    else el.setAttribute('style', style)
  })
}

function fitWhole(el: HTMLImageElement, restores: Restore[]) {
  const cs = getComputedStyle(el)
  if (!el.naturalWidth || cs.objectFit !== 'contain') return false
  const at = cs.objectPosition
    .split(' ')
    .map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5)) as [number, number]
  const box = paintedBox(
    { width: el.offsetWidth, height: el.offsetHeight },
    { width: el.naturalWidth, height: el.naturalHeight },
    at,
  )
  keepStyle(el, restores)
  Object.assign(el.style, {
    width: `${String(box.width)}px`,
    height: `${String(box.height)}px`,
  })
  if (cs.position === 'absolute')
    Object.assign(el.style, {
      left: `${String(el.offsetLeft + box.left)}px`,
      top: `${String(el.offsetTop + box.top)}px`,
      right: 'auto',
      bottom: 'auto',
    })
  return true
}

function holdStill(el: HTMLElement, restores: Restore[]) {
  keepStyle(el, restores)
  Object.assign(el.style, {
    transition: 'none',
    transform: 'none',
    filter: 'none',
    clipPath: 'none',
  })
}

function capOf(el: Element | null) {
  return el?.closest('a')?.querySelector<HTMLElement>('[data-carry-cap]') ?? null
}

function name(el: HTMLElement | null, value: string) {
  if (el) el.style.viewTransitionName = value
}

let finishLast: (() => void) | undefined

export function carryPhoto(
  from: HTMLImageElement,
  change: () => Promise<void> | void,
  find: () => HTMLImageElement | null | Promise<HTMLImageElement | null>,
  kind: CarryKind,
) {
  finishLast?.()
  const root = document.documentElement
  const restores: Restore[] = []
  const unfit = () => {
    restores.splice(0).forEach((restore) => {
      restore()
    })
  }
  const fromWhole = fitWhole(from, restores)
  if (!fromWhole) holdStill(from, restores)
  root.classList.remove(...KINDS, ...ENDINGS)
  name(from, 'carry')
  name(capOf(from), 'carry-cap')
  root.classList.add(kind)
  const fromSource = from.currentSrc
  let to: HTMLImageElement | null = null

  const end = () => {
    if (finishLast !== end) return
    finishLast = undefined
    name(from, '')
    name(capOf(from), '')
    name(to, '')
    name(capOf(to), '')
    unfit()
    root.classList.remove(kind, ...ENDINGS)
  }
  finishLast = end

  const transition = document.startViewTransition(async () => {
    name(from, '')
    name(capOf(from), '')
    unfit()
    await Promise.all([change(), new Promise((resolve) => setTimeout(resolve, SETTLE))])
    if (finishLast !== end) return
    const found = await find()
    await decoded(found)
    if (finishLast !== end) return
    to = found && onScreen(found) ? found : null
    const toWhole = !!to && fitWhole(to, restores)
    if (to && !toWhole) holdStill(to, restores)
    const ending = carryEnding({
      found: !!to,
      fromWhole,
      toWhole,
      sameSource: !!to && samePhoto(to.currentSrc, fromSource),
    })
    if (ending !== 'plain') root.classList.add(ending)
    name(to, 'carry')
    name(capOf(to), 'carry-cap')
  })
  transition.ready.catch(() => {})
  transition.finished.then(end, end)
  return transition
}
