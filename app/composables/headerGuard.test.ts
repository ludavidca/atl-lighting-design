import { describe, expect, it } from 'vitest'
import {
  assistDistance,
  backstopOpacity,
  GUARD_START,
  headerWords,
  mayReturn,
  nextGuard,
} from './headerGuard'

const box = (top: number, bottom: number, left = 0, right = 100) => ({ top, bottom, left, right })
const words = headerWords([box(20, 50), box(30, 56, 300, 400), box(0, 0)])

describe('header guard', () => {
  it('draws the breaker line 8px under the lowest word, ignoring empty boxes', () => {
    expect(words?.line).toBe(64)
    expect(words?.top).toBe(20)
  })

  it('steps aside at once for text and comes back only after a settle, when allowed', () => {
    const aside = nextGuard(GUARD_START, true, false, 0)
    expect(aside.guard).toBe('text')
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
    expect(assistDistance(words, [box(-200, -170)], 2000)).toBeNull()
  })

  it('leaves text below the line alone and fades text inside it with the header', () => {
    if (!words) throw new Error('no words')
    expect(backstopOpacity(64, words, 1)).toBe(1)
    expect(backstopOpacity(40, words, 1)).toBe(0)
    expect(backstopOpacity(40, words, 0.25)).toBe(0.75)
  })
})
