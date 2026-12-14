import { describe, expect, it } from 'vitest'
import { project } from '../../shared/schema/content'
import han from '../../tests/fixtures/content/projects/han-culture-museum.json'
import { publicFolder, publicRecord } from './usePublicContent'

describe('public content', () => {
  it('removes editor-only fields at every depth', () => {
    const awards = { awards: [{ id: 'a', source: { cn: 'x' }, machineTranslated: ['name.en'] }] }
    expect(publicRecord(awards)).toEqual({ awards: [{ id: 'a' }] })
  })

  it('leaves out hidden projects and checks each one against the content rules', () => {
    const shown = publicFolder([han, { ...han, slug: 'secret', hidden: true }], project)
    expect(shown.map((item) => item.slug)).toEqual(['han-culture-museum'])
    expect(shown[0]).not.toHaveProperty('machineTranslated')
    expect(() => publicFolder([{ ...han, year: 'soon' }], project)).toThrow()
  })
})
