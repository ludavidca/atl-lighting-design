export type CarryKind = 'vt-page' | 'vt-open' | 'vt-close'
export type CarryEnding = 'carry-new' | 'carry-old' | 'carry-lost' | 'plain'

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

export const photoId = (src: string) => /\/photos\/([^/]+)\//.exec(src)?.[1] ?? src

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

export interface Place {
  photo: string
  box: string
}

export function keptPlaces(before: Place[], after: Place[]) {
  const was = new Set(before.map((p) => `${p.photo} ${p.box}`))
  return after.filter((p) => was.has(`${p.photo} ${p.box}`))
}

export type SceneState = 'new' | 'armed' | 'played'
export type SceneAction = 'arm' | 'finish' | 'play' | 'none'

interface Box {
  top: number
  bottom: number
}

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
