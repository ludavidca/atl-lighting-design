import { describe, expect, it } from 'vitest'
import {
  fitted,
  moved,
  onScreen,
  panned,
  resized,
  withRatio,
  zoomedAt,
  zoomLimits,
} from './crop-view'

const stage = { width: 600, height: 400 }
const photo = { width: 3000, height: 2000 }
const crop = { x: 300, y: 200, width: 2400, height: 1600 }

describe('crop view', () => {
  it('fits the whole photo, zooms around the pointer up to 4x, and pans no further than the photo', () => {
    const fit = fitted(stage, photo)
    expect(fit).toEqual({ scale: 0.2, x: 0, y: 0 })
    expect(zoomLimits(stage, photo).most).toBeCloseTo(0.8)
    const zoomed = zoomedAt(fit, stage, photo, 0.4, { x: 150, y: 100 })
    expect(onScreen({ x: 750, y: 500, width: 0, height: 0 }, zoomed)).toMatchObject({
      x: 150,
      y: 100,
    })
    expect(zoomedAt(fit, stage, photo, 9, { x: 0, y: 0 }).scale).toBeCloseTo(0.8)
    expect(zoomedAt(zoomed, stage, photo, 0.01, { x: 0, y: 0 })).toEqual(fit)
    expect(panned(zoomed, stage, photo, { x: 5000, y: -5000 })).toEqual({
      scale: 0.4,
      x: 0,
      y: -400,
    })
  })

  it('a handle moves only its own edges and stops at the photo; a ratio keeps the opposite corner', () => {
    expect(resized(crop, photo, 'n', { x: 40, y: 150 }, 10, 0)).toEqual({
      ...crop,
      y: 350,
      height: 1450,
    })
    expect(resized(crop, photo, 'sw', { x: -900, y: 900 }, 10, 0)).toEqual({
      x: 0,
      y: 200,
      width: 2700,
      height: 1800,
    })
    const kept = resized(crop, photo, 'se', { x: -600, y: 0 }, 10, 3 / 2)
    expect(kept).toEqual({ x: 300, y: 200, width: 1800, height: 1200 })
    expect(resized(crop, photo, 'n', { x: 0, y: -150 }, 10, 3 / 2)).toEqual({
      x: 187.5,
      y: 50,
      width: 2625,
      height: 1750,
    })
    expect(resized(crop, photo, 'w', { x: 300, y: 0 }, 10, 3 / 2)).toEqual({
      x: 600,
      y: 300,
      width: 2100,
      height: 1400,
    })
    expect(resized(crop, photo, 'nw', { x: -600, y: -600 }, 10, 2)).toEqual({
      x: 0,
      y: 450,
      width: 2700,
      height: 1350,
    })
  })

  it('moving keeps the crop inside the photo, and a ratio is fitted around the crop centre', () => {
    expect(moved(crop, photo, { x: 900, y: -900 })).toEqual({ ...crop, x: 600, y: 0 })
    expect(withRatio({ x: 0, y: 0, ...photo }, photo, 16 / 9)).toEqual({
      x: 0,
      y: 156.25,
      width: 3000,
      height: 1687.5,
    })
  })
})
