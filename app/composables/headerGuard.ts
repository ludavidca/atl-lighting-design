export interface GuardBox {
  top: number
  bottom: number
  left: number
  right: number
}

export interface GuardWords {
  boxes: GuardBox[]
  top: number
  line: number
}

export type Guard = 'clear' | 'text'

export interface GuardState {
  guard: Guard
  clearSince: number
}

export const GUARD_START: GuardState = { guard: 'clear', clearSince: 0 }

const MARGIN = 8
const SIDE = 12
const HIDE_EARLY = 4
const LOOK_UP = 16
const AHEAD_MS = 100
const SHOW_AFTER = 120
const ROOM_MIN = 120
const ROOM_SHARE = 1.5
const ROOM_VIEW = 0.35
const MEANINGFUL_UP = 240
const NEAR_TOP = 80
const ASSIST_MAX = 200
const ASSIST_DONE = 0.7

export function headerWords(rects: GuardBox[]): GuardWords | null {
  const shown = rects.filter((r) => r.right > r.left && r.bottom > r.top)
  if (!shown.length) return null
  return {
    boxes: shown.map((r) => ({ ...r, left: r.left - SIDE, right: r.right + SIDE })),
    top: Math.min(...shown.map((r) => r.top)),
    line: Math.max(...shown.map((r) => r.bottom)) + MARGIN,
  }
}

export function inBand(
  words: GuardWords,
  lines: GuardBox[],
  below: number,
  above: number,
): GuardBox[] {
  return lines.filter(
    (l) =>
      l.top < words.line + below &&
      l.bottom > words.top - above &&
      words.boxes.some((b) => l.right > b.left && l.left < b.right),
  )
}

export function textReach(guard: Guard, speed: number) {
  const ahead = Math.abs(speed) * AHEAD_MS
  return {
    below: (guard === 'text' ? 0 : -HIDE_EARLY) + (speed > 0 ? ahead : 0),
    above: LOOK_UP + (speed < 0 ? ahead : 0),
  }
}

export function roomNeeded(headerHeight: number, viewHeight: number) {
  return Math.max(ROOM_MIN, ROOM_SHARE * headerHeight, ROOM_VIEW * viewHeight)
}

export function mayReturn(scrollY: number, upRun: number, roomClear: boolean) {
  return scrollY < NEAR_TOP || upRun >= MEANINGFUL_UP || roomClear
}

export function nextGuard(
  state: GuardState,
  under: boolean,
  returnable: boolean,
  now: number,
): GuardState {
  if (under) return { guard: 'text', clearSince: 0 }
  if (state.guard === 'clear') return state
  if (!returnable) return { guard: 'text', clearSince: 0 }
  const clearSince = state.clearSince || now
  return now - clearSince > SHOW_AFTER ? GUARD_START : { guard: 'text', clearSince }
}

export function assistDistance(
  words: GuardWords,
  under: GuardBox[],
  travelled: number,
): number | null {
  if (!under.length) return null
  const need = Math.ceil(Math.max(...under.map((l) => words.line - l.top))) + 1
  const allowed = Math.min(ASSIST_MAX, (travelled * (1 - ASSIST_DONE)) / ASSIST_DONE)
  return need > 0 && need <= allowed ? need : null
}

export function backstopOpacity(lineTop: number, words: GuardWords, headerOpacity: number) {
  if (lineTop >= words.line) return 1
  const near = Math.min(1, Math.max(0, (lineTop - words.line + MARGIN) / MARGIN))
  return 1 - headerOpacity * (1 - near)
}
