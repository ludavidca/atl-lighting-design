import { describe, expect, it } from 'vitest'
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
} from './headerGuard'

const box = (top: number, bottom: number, left = 0, right = 100) => ({ top, bottom, left, right })
const words = headerWords([box(20, 50), box(30, 56, 300, 400), box(0, 0)])

describe('header guard', () => {
  it('draws the breaker line 8px under the lowest word, ignoring empty boxes', () => {
    expect(words?.line).toBe(64)
    expect(words?.top).toBe(20)
    expect(headerWords([box(0, 0)])).toBeNull()
  })

  it('finds text under the words, reaching further ahead in the direction of scroll', () => {
    if (!words) throw new Error('no words')
    const lines = [box(62, 80), box(0, 10), box(30, 50, 500, 600)]
    const still = textReach('clear', 0)
    expect(inBand(words, lines, still.below, still.above)).toEqual([box(0, 10)])
    const down = textReach('text', 0.5)
    expect(inBand(words, lines, down.below, down.above)).toEqual([box(62, 80), box(0, 10)])
    const up = textReach('clear', -1)
    expect(inBand(words, [box(-110, -90)], up.below, up.above)).toHaveLength(1)
  })

  it('needs room of at least 120px, or more on a tall header or a tall screen', () => {
    expect(roomNeeded(60, 300)).toBe(120)
    expect(roomNeeded(100, 300)).toBe(150)
    expect(roomNeeded(60, 1000)).toBe(350)
  })

  it('steps aside at once for text and comes back only after a settle, when allowed', () => {
    const aside = nextGuard(GUARD_START, true, false, 0)
    expect(aside.guard).toBe('text')
    expect(nextGuard(GUARD_START, false, false, 0)).toBe(GUARD_START)
    expect(nextGuard(aside, false, false, 100).guard).toBe('text')
    const waiting = nextGuard(aside, false, true, 100)
    expect(nextGuard(waiting, false, true, 180).guard).toBe('text')
    expect(nextGuard(waiting, false, true, 240).guard).toBe('clear')
  })

  it('may come back near the top, after a long scroll up, or with room under it', () => {
    expect(mayReturn(40, 0, false)).toBe(true)
    expect(mayReturn(900, 300, false)).toBe(true)
    expect(mayReturn(900, 0, true)).toBe(true)
    expect(mayReturn(900, 100, false)).toBe(false)
  })

  it('assists only a short way, once most of the way has been scrolled', () => {
    if (!words) throw new Error('no words')
    const under = [box(40, 70)]
    expect(assistDistance(words, under, 400)).toBe(25)
    expect(assistDistance(words, under, 40)).toBeNull()
    expect(assistDistance(words, [], 400)).toBeNull()
    expect(assistDistance(words, [box(-200, -170)], 2000)).toBeNull()
  })

  it('leaves text below the line alone and fades text inside it with the header', () => {
    if (!words) throw new Error('no words')
    expect(backstopOpacity(64, words, 1)).toBe(1)
    expect(backstopOpacity(40, words, 1)).toBe(0)
    expect(backstopOpacity(40, words, 0.25)).toBe(0.75)
  })
})
