import { describe, expect, it } from 'vitest'
import { sceneStep } from './useCompanyScenes'

const view = { height: 1000, atEnd: false }
const at = (top: number, height = 200) => ({ top, bottom: top + height })

describe('company scenes', () => {
  it('leaves alone what is on screen when the page opens', () => {
    expect(sceneStep('new', at(300), 0.94, view)).toEqual({ state: 'played', action: 'keep' })
  })

  it('gets ready below the screen and plays once met on the way down', () => {
    const armed = sceneStep('new', at(1200), 0.94, view)
    expect(armed).toEqual({ state: 'armed', action: 'arm' })
    expect(sceneStep('armed', at(950), 0.94, view).action).toBe('keep')
    expect(sceneStep('armed', at(900), 0.94, view)).toEqual({ state: 'played', action: 'play' })
  })

  it('shows a scene whole, with nothing playing, when it is met scrolling up', () => {
    expect(sceneStep('armed', at(-400), 0.94, view)).toEqual({ state: 'played', action: 'finish' })
    expect(sceneStep('played', at(300), 0.94, view).action).toBe('keep')
  })

  it('plays at the end of the page even short of its line', () => {
    expect(sceneStep('armed', at(970, 20), 0.94, { height: 1000, atEnd: true }).action).toBe('play')
  })
})
