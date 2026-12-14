import { describe, expect, it } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import { previewImages, previewList, previewProject, previewSources } from './preview'

const fixture = readContent('tests/fixtures/content')
if (fixture.kind !== 'read') throw new Error('fixture content has links')

const photo = { id: 'new-photo', width: 3000, height: 2000 }
const withNew = {
  ...fixture.files,
  'projects/new-one.json': JSON.stringify({
    slug: 'new-one',
    category: 'commercial',
    title: { en: 'New One', cn: '新案例' },
    location: { en: '', cn: '' },
    images: [photo],
    machineTranslated: ['title.en'],
  }),
  'projects/empty.json': JSON.stringify({
    slug: 'empty',
    category: 'commercial',
    title: { en: '', cn: '' },
    location: { en: '', cn: '' },
    images: [],
  }),
}

describe('preview', () => {
  it('shows the draft as the website would: unpublished projects with photos, no hidden ones, no editor fields', () => {
    const slugs = previewList(withNew).map((project) => project.slug)
    expect(slugs).toContain('new-one')
    expect(slugs).not.toContain('empty')
    const page = previewProject(withNew, 'new-one')
    expect(page?.project.cover).toEqual(photo)
    expect(page && 'machineTranslated' in page.project).toBe(false)
    expect(previewProject(withNew, 'empty')).toBeNull()
  })

  it('asks for the covers, plus every photo of the project shown', () => {
    expect(previewImages(withNew, { kind: 'projects' })).toHaveLength(previewList(withNew).length)
    expect(previewImages(withNew, { kind: 'project', slug: 'new-one' })).toContainEqual(photo)
  })

  it('still shows projects when the other files are missing or not valid yet', () => {
    const files = {
      'projects/new-one.json': withNew['projects/new-one.json'],
      'awards.json': '{"awards": "not yet"}',
    }
    expect(previewList(files).map((project) => project.slug)).toEqual(['new-one'])
    expect(previewProject(files, 'new-one')?.category).toBeUndefined()
    expect(previewImages(files, { kind: 'project', slug: 'gone' })).toEqual([photo])
  })

  it('uses the editor photo address when it has one, and the website photo otherwise', () => {
    const fallback = () => ({ avif: 'a', webp: 'w', fallback: 'f' })
    const sources = previewSources({ 'new-photo': 'https://storage/new.webp' }, fallback)
    expect(sources(photo)).toEqual({
      avif: '',
      webp: 'https://storage/new.webp 1600w',
      fallback: 'https://storage/new.webp',
    })
    expect(sources({ ...photo, id: 'other' })).toEqual(fallback())
  })
})
