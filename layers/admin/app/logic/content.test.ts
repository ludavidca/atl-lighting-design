import { describe, expect, it } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import { validateContent } from '../../../../shared/schema/validate'
import {
  awardYears,
  addAward,
  deleteAward,
  moveAward,
  readAwards,
  setInternational,
} from './awards'
import { changes, draftTexts, startDraft, type Draft } from './draft'
import { findProject } from './editing'
import {
  addNews,
  deleteNews,
  findNews,
  listNews,
  moveBlock,
  setParagraph,
  setTitle,
  updateNews,
} from './news'
import { publishedBy, restoreDraft, summarise } from './restore'
import { addOffice, attachPhoto, editPhotoEverywhere, readPage, updatePage } from './pages'

const fixture = readContent('tests/fixtures/content')
if (fixture.kind !== 'read') throw new Error('fixture content has links')

const start = () =>
  startDraft({
    commit: 'c'.repeat(40),
    files: Object.fromEntries(
      Object.entries(fixture.files).map(([path, text]) => [path, { version: `v-${path}`, text }]),
    ),
  })

const valid = (draft: Draft) => validateContent(draftTexts(draft), { photos: 'skip' }).errors
const photo = { id: 'abc123', width: 2400, height: 1600 }
const years = (draft: Draft) =>
  awardYears(readAwards(draft).awards).map(({ year, items }) => [year, items.map((a) => a.id)])

describe('news', () => {
  it('T014-1 a new article is dated today, sorts by date, and publishes as one new file', () => {
    const added = addNews(start(), '2026-12-14')
    const { slug } = added
    let { draft } = added
    expect(listNews(draft)[0]?.slug).toBe(slug)

    draft = updateNews(draft, slug, (item) => ({
      ...setParagraph(setTitle(setTitle(item, 'en', 'Opening'), 'cn', '开业'), 0, 'en', 'Hello'),
      body: [{ type: 'paragraph', text: { en: 'Hello', cn: '你好' } }],
    }))
    expect(valid(draft)).toEqual([])
    expect(changes(draft)).toEqual([
      expect.objectContaining({ path: `news/${slug}.json`, version: null }),
    ])

    draft = updateNews(draft, slug, (item) => ({ ...item, date: '2020-01-01' }))
    expect(listNews(draft).at(-1)?.slug).toBe(slug)
  })

  it('deleting an unpublished article leaves nothing to publish; a published one is a deletion', () => {
    const { draft, slug } = addNews(start(), '2026-12-14')
    expect(changes(deleteNews(draft, slug))).toEqual([])
    expect(changes(deleteNews(start(), 'ies-awards-2026'))).toEqual([
      { path: 'news/ies-awards-2026.json', version: 'v-news/ies-awards-2026.json', text: null },
    ])
  })

  it('editing a translated paragraph clears its mark, and moving a block keeps marks on their text', () => {
    let draft = updateNews(start(), 'ies-awards-2026', (item) => setParagraph(item, 0, 'en', 'New'))
    expect(findNews(draft, 'ies-awards-2026')?.machineTranslated).toEqual([
      'title.en',
      'body.2.text.en',
    ])
    draft = updateNews(draft, 'ies-awards-2026', (item) => moveBlock(item, 2, 0))
    expect(findNews(draft, 'ies-awards-2026')?.machineTranslated).toEqual([
      'title.en',
      'body.0.text.en',
    ])
  })
})

describe('awards', () => {
  it('T014-2 moving an award to another year changes its year and hand order', () => {
    const draft = moveAward(start(), 'cies-2014-guishui', 2023, 0)
    expect(years(draft)).toEqual([
      [2023, ['cies-2014-guishui', 'ies-2023-fangxia']],
      [2022, ['darc-2022-fangxia']],
    ])
    expect(valid(draft)).toEqual([])
  })

  it('a new award goes first in its year, and deleting removes it', () => {
    const { draft, id } = addAward(start(), 2022)
    expect(years(draft)[1]).toEqual([2022, [id, 'darc-2022-fangxia']])
    expect(years(deleteAward(draft, id))).toEqual(years(start()))
  })

  it('marking a body international changes only that body', () => {
    const bodies = readAwards(setInternational(start(), 'cies', true)).bodies
    expect(bodies.map((body) => body.international)).toEqual([true, true, true])
  })
})

describe('page text and offices', () => {
  it('T014-3 editing the footer and an office gives valid changes to those files only', () => {
    let draft = updatePage(start(), 'pages/site.json', (site) => ({
      ...site,
      footer: { en: '© ATL 2027', cn: '© 艾特 2027' },
    }))
    draft = updatePage(draft, 'offices.json', (offices) =>
      offices.map((office) =>
        office.id === 'xian' ? { ...office, phone: '+86 29 1234 5678' } : office,
      ),
    )
    expect(valid(draft)).toEqual([])
    expect(changes(draft).map((change) => change.path)).toEqual(['pages/site.json', 'offices.json'])
  })

  it('a new office is blank and must be filled in before publishing', () => {
    const draft = updatePage(start(), 'offices.json', addOffice)
    expect(readPage(draft, 'offices.json')?.at(-1)?.id).toBe('office')
    expect(valid(draft).map((problem) => problem.file)).toContain('offices.json')
  })
})

describe('photos', () => {
  it('an upload lands where it was started: article gallery and cover, office, slideshow', () => {
    const added = addNews(start(), '2026-12-14')
    const { slug } = added
    let { draft } = added
    draft = attachPhoto(draft, `news:${slug}`, photo)
    expect(findNews(draft, slug)?.cover).toEqual(photo)
    expect(findNews(draft, slug)?.body.at(-1)).toEqual({ type: 'image', image: photo })

    draft = attachPhoto(draft, 'fangxia-hotel', photo)
    expect(findProject(draft, 'fangxia-hotel')?.images.at(-1)).toEqual(photo)
    draft = attachPhoto(draft, 'office:calgary', photo)
    expect(readPage(draft, 'offices.json')?.at(-1)?.photo).toEqual(photo)
    draft = attachPhoto(draft, 'slide:', photo)
    expect(readPage(draft, 'pages/home.json')?.slides.at(-1)).toEqual({ image: photo })
  })

  it('a crop shows everywhere the photo is used', () => {
    const cropped = {
      id: '7a0b3e5d2c9f1846',
      width: 2400,
      height: 1600,
      crop: { x: 0, y: 0, width: 0.5, height: 0.5 },
    }
    const article = findNews(editPhotoEverywhere(start(), cropped), 'ies-awards-2026')
    expect(article?.cover).toEqual(cropped)
    expect(article?.body[1]).toEqual({ type: 'image', image: cropped })
  })
})

describe('restore', () => {
  const snapshot = (commit: string, files: Record<string, string>) => ({
    commit,
    files: Object.fromEntries(
      Object.entries(files).map(([path, text]) => [path, { version: `${commit}-${path}`, text }]),
    ),
  })
  const then = snapshot('a', {
    'pages/site.json': '{"v":1}\n',
    'news/old.json': '{"v":1}\n',
    'offices.json': '[]\n',
  })
  const now = snapshot('b', {
    'pages/site.json': '{"v":2}\n',
    'news/new.json': '{"v":1}\n',
    'offices.json': '[]\n',
  })

  it('T014-4 restoring puts back the old files as changes on top of the current versions', () => {
    const draft = restoreDraft(now, then)
    expect(changes(draft)).toEqual([
      { path: 'pages/site.json', version: 'b-pages/site.json', text: '{\n  "v": 1\n}\n' },
      { path: 'news/old.json', version: null, text: '{\n  "v": 1\n}\n' },
      { path: 'news/new.json', version: 'b-news/new.json', text: null },
    ])
    expect(summarise(draft)).toEqual({
      back: ['news/old.json'],
      revert: ['pages/site.json'],
      gone: ['news/new.json'],
    })
  })

  it('reads who published from the commit message', () => {
    expect(publishedBy('Publish by dad@example.com: news/a.json')).toBe('dad@example.com')
    expect(publishedBy('Ticket 8: projects grid')).toBeUndefined()
  })
})
