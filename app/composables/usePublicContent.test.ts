import { describe, expect, it } from 'vitest'
import * as rules from '../../shared/schema/content'
import han from '../../tests/fixtures/content/projects/han-culture-museum.json'
import { publicContent, publicFolder, publicRecord } from './usePublicContent'

const schemas = () => Promise.resolve(rules)

describe('public content', () => {
  it('removes editor-only fields at every depth', () => {
    const awards = { awards: [{ id: 'a', source: { cn: 'x' }, machineTranslated: ['name.en'] }] }
    expect(publicRecord(awards)).toEqual({ awards: [{ id: 'a' }] })
  })

  it('leaves out hidden projects and checks each one against the content rules', () => {
    const shown = publicFolder([han, { ...han, slug: 'secret', hidden: true }], rules.project)
    expect(shown.map((item) => item.slug)).toEqual(['han-culture-museum'])
    expect(() => publicFolder([{ ...han, year: 'soon' }], rules.project)).toThrow()
  })

  it('reads the fixture content folder without hidden projects or editor-only fields', async () => {
    const content = publicContent(
      {
        '': import.meta.glob('../../tests/fixtures/content/*.json', { import: 'default' }),
        projects: import.meta.glob('../../tests/fixtures/content/projects/*.json', {
          import: 'default',
        }),
      },
      schemas,
    )
    const projects = await content.projects()
    expect(projects.map((item) => item.slug)).not.toContain('lakeside-office')
    expect(JSON.stringify(projects)).not.toContain('machineTranslated')
    expect((await content.file('categories'))?.length).toBe(4)
    expect(await content.file('pages/home')).toBeUndefined()
    expect(await content.news()).toEqual([])
  })

  it('takes a file from its own folder, not a same-named file elsewhere', async () => {
    const content = publicContent(
      {
        '': { './order.json': () => Promise.resolve({ '2020': ['right'] }) },
        pages: { './pages/order.json': () => Promise.resolve({ '2020': ['wrong'] }) },
      },
      schemas,
    )
    expect(await content.file('order')).toEqual({ '2020': ['right'] })
  })
})
