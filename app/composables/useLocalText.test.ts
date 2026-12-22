import { describe, expect, it } from 'vitest'
import { paragraphs } from './useLocalText'

describe('paragraphs', () => {
  it('splits text at blank lines and drops empty ones', () => {
    expect(paragraphs('One.\n\nTwo.\n  \n\nThree.\n')).toEqual(['One.', 'Two.', 'Three.'])
  })
})
