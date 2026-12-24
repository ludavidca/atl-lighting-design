import { describe, expect, it } from 'vitest'
import {
  HEADER_START,
  headerAfterScroll,
  nextHeaderState,
  restedHeader,
  settledHeader,
  type HeaderState,
} from './useHeaderScroll'

const at = (y: number): HeaderState => ({ ...HEADER_START, y })

const scrollThrough = (ys: number[], from: HeaderState = HEADER_START) =>
  ys.reduce((state, y) => nextHeaderState(state, y), from)

describe('header on scroll', () => {
  it('starts shown and clear at the top', () => {
    expect(HEADER_START).toMatchObject({ visibility: 'shown', shade: 'clear' })
  })

  it('stays while scrolling less than 24px down', () => {
    expect(scrollThrough([110, 120], at(100)).visibility).toBe('shown')
  })

  it('leaves after more than 24px down past 80px', () => {
    expect(scrollThrough([115, 130], at(100)).visibility).toBe('gone')
  })

  it('never leaves above 80px', () => {
    expect(scrollThrough([20, 40, 79]).visibility).toBe('shown')
  })

  it('leaves while something marked is in its band, even near the top or scrolling up', () => {
    expect(nextHeaderState(HEADER_START, 30, true).visibility).toBe('gone')
    expect(scrollThrough([590, 580], scrollThrough([400, 500, 600])).visibility).toBe('shown')
    expect(nextHeaderState(at(150), 120, true).visibility).toBe('gone')
    expect(nextHeaderState(nextHeaderState(HEADER_START, 30, true), 0).visibility).toBe('shown')
    expect(settledHeader(50, true).visibility).toBe('gone')
  })

  it('comes back at rest after scrolling up if the marked element is not in its band', () => {
    const held = nextHeaderState(scrollThrough([400, 300]), 250, true)
    expect(held.visibility).toBe('gone')
    expect(restedHeader(held, false).visibility).toBe('shown')
    expect(restedHeader(held, true).visibility).toBe('gone')
    expect(restedHeader(scrollThrough([400, 500, 600]), false).visibility).toBe('gone')
  })

  it('returns after more than 16px up', () => {
    const gone = scrollThrough([400, 500, 600])
    expect(gone.visibility).toBe('gone')
    expect(scrollThrough([590], gone).visibility).toBe('gone')
    expect(scrollThrough([590, 580], gone).visibility).toBe('shown')
  })

  it('returns at the top of the page', () => {
    const gone = scrollThrough([400, 500, 600])
    expect(scrollThrough([60], gone).visibility).toBe('shown')
  })

  it('a change of direction starts the count again', () => {
    const state = scrollThrough([210, 200, 220], at(200))
    expect(state.visibility).toBe('shown')
    expect(scrollThrough([226], state).visibility).toBe('gone')
  })

  it('gets its darker shade from 80px down', () => {
    expect(scrollThrough([79]).shade).toBe('clear')
    expect(scrollThrough([80]).shade).toBe('over')
    expect(scrollThrough([80, 10]).shade).toBe('clear')
  })

  it('shows again after a page change, wherever the new page lands', () => {
    const settled = settledHeader(900)
    expect(settled).toMatchObject({ visibility: 'shown', shade: 'over' })
    expect(scrollThrough([920], settled).visibility).toBe('shown')
  })

  it('stays shown through a scroll the page change made', () => {
    const gone = scrollThrough([400, 500, 600])
    expect(headerAfterScroll(gone, 1200, true).visibility).toBe('shown')
    expect(headerAfterScroll(gone, 1200, false).visibility).toBe('gone')
  })
})
