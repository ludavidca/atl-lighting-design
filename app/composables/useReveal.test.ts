import { describe, expect, it } from 'vitest'
import { revealPlan } from './useReveal'

const box = (top: number, height = 200) => ({ top, bottom: top + height, height })

describe('reveal plan', () => {
  it('brings in only entries on the first screen that have a height', () => {
    const plan = revealPlan([box(-300), box(100), box(200, 0), box(700), box(900), box(2000)], 900)
    expect(plan.map((step) => step.index)).toEqual([1, 3])
  })

  it('starts entries 80ms apart, no later than the fourth', () => {
    const plan = revealPlan(
      [0, 1, 2, 3, 4, 5].map((i) => box(i * 100, 50)),
      900,
    )
    expect(plan.map((step) => step.delay)).toEqual([80, 160, 240, 320, 320, 320])
  })

  it('counts the stagger among entries on screen only', () => {
    const plan = revealPlan([box(-500), box(100)], 900)
    expect(plan).toEqual([{ index: 1, delay: 80 }])
  })
})
