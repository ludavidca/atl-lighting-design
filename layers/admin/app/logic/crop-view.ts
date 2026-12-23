export interface Size {
  width: number
  height: number
}
export interface Box extends Size {
  x: number
  y: number
}
export interface View {
  scale: number
  x: number
  y: number
}
export interface Point {
  x: number
  y: number
}
export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const EDGES: Edge[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const MAX_ZOOM = 4

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function zoomLimits(stage: Size, photo: Size) {
  const fit = Math.min(stage.width / photo.width, stage.height / photo.height)
  return { fit, most: Math.max(fit, Math.min(fit * MAX_ZOOM, 1)) }
}

function placed(stage: Size, photo: Size, scale: number, at: Point): View {
  const along = (room: number, length: number, offset: number) =>
    length <= room ? (room - length) / 2 : clamp(offset, room - length, 0)
  return {
    scale,
    x: along(stage.width, photo.width * scale, at.x),
    y: along(stage.height, photo.height * scale, at.y),
  }
}

export const fitted = (stage: Size, photo: Size): View =>
  placed(stage, photo, zoomLimits(stage, photo).fit, { x: 0, y: 0 })

export function zoomedAt(view: View, stage: Size, photo: Size, scale: number, at: Point): View {
  const { fit, most } = zoomLimits(stage, photo)
  const next = clamp(scale, fit, most)
  const k = next / view.scale
  return placed(stage, photo, next, {
    x: at.x - (at.x - view.x) * k,
    y: at.y - (at.y - view.y) * k,
  })
}

export const panned = (view: View, stage: Size, photo: Size, by: Point): View =>
  placed(stage, photo, view.scale, { x: view.x + by.x, y: view.y + by.y })

export const onScreen = (box: Box, view: View): Box => ({
  x: view.x + box.x * view.scale,
  y: view.y + box.y * view.scale,
  width: box.width * view.scale,
  height: box.height * view.scale,
})

export const whole = (photo: Size): Box => ({ x: 0, y: 0, ...photo })

export function moved(crop: Box, photo: Size, by: Point): Box {
  return {
    ...crop,
    x: clamp(crop.x + by.x, 0, photo.width - crop.width),
    y: clamp(crop.y + by.y, 0, photo.height - crop.height),
  }
}

export function withRatio(crop: Box, photo: Size, ratio: number): Box {
  const width = Math.min(photo.width, photo.height * ratio)
  const height = width / ratio
  return {
    x: clamp(crop.x + crop.width / 2 - width / 2, 0, photo.width - width),
    y: clamp(crop.y + crop.height / 2 - height / 2, 0, photo.height - height),
    width,
    height,
  }
}

function anchored(box: Box, start: Box, photo: Size, edge: Edge, ratio: number): Box {
  const across = edge.includes('e') || edge.includes('w')
  const down = edge.includes('n') || edge.includes('s')
  const change = (now: number, was: number) => Math.abs(now / was - 1)
  const byWidth = change(box.width, start.width) >= change(box.height, start.height)
  const width = !down || (across && byWidth) ? box.width : box.height * ratio
  const height = width / ratio
  const side = (low: boolean, high: boolean, start: number, length: number, room: number) => {
    const anchor = low ? start + length : high ? start : start + length / 2
    const space = low ? anchor : high ? room - anchor : 2 * Math.min(anchor, room - anchor)
    return { anchor, space }
  }
  const x = side(edge.includes('w'), edge.includes('e'), box.x, box.width, photo.width)
  const y = side(edge.includes('n'), edge.includes('s'), box.y, box.height, photo.height)
  const k = Math.min(1, x.space / width, y.space / height)
  const place = (low: boolean, high: boolean, anchor: number, length: number) =>
    low ? anchor - length : high ? anchor : anchor - length / 2
  return {
    x: place(edge.includes('w'), edge.includes('e'), x.anchor, width * k),
    y: place(edge.includes('n'), edge.includes('s'), y.anchor, height * k),
    width: width * k,
    height: height * k,
  }
}

export function resized(
  crop: Box,
  photo: Size,
  edge: Edge,
  by: Point,
  least: number,
  ratio: number,
): Box {
  let left = crop.x
  let top = crop.y
  let right = crop.x + crop.width
  let bottom = crop.y + crop.height
  if (edge.includes('w')) left = clamp(left + by.x, 0, right - least)
  if (edge.includes('e')) right = clamp(right + by.x, left + least, photo.width)
  if (edge.includes('n')) top = clamp(top + by.y, 0, bottom - least)
  if (edge.includes('s')) bottom = clamp(bottom + by.y, top + least, photo.height)
  const box = { x: left, y: top, width: right - left, height: bottom - top }
  return ratio ? anchored(box, crop, photo, edge, ratio) : box
}
