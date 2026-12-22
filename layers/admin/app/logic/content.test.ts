import { describe, expect, it } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import { validateContent } from '../../../../shared/schema/validate'
import {
  addAward,
  addBody,
  awardYears,
  deleteAward,
  findAward,
  moveAward,
  readAwards,
  setInternational,
  toggleProject,
  updateAward,
} from './awards'
import { changes, draftTexts, startDraft, type Draft } from './draft'
import { findProject } from './editing'
import {
  addNews,
  addNewsPhoto,
  addParagraph,
  confirmNewsTranslation,
  deleteNews,
  findNews,
  listNews,
  moveBlock,
  removeBlock,
  renameNews,
  setParagraph,
  setTitle,
  updateNews,
} from './news'
import { publishedBy, restoreDraft, summarise } from './restore'
import { addOffice, attachPhoto, editPhotoEverywhere, readPage, updatePage } from './pages'
import { moveItem } from './lists'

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

    draft = updateNews(draft, slug, (item) => ({ ...item, date: '2010-01-01' }))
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

  it('a new article takes its address from the English title; a published one keeps its address', () => {
    const { draft, slug } = addNews(start(), '2026-12-14')
    const renamed = renameNews(draft, slug, 'Shanghai Studio')
    expect(renamed.slug).toBe('shanghai-studio')
    expect(listNews(renamed.draft)[0]?.slug).toBe('shanghai-studio')
    expect(findNews(renamed.draft, slug)).toBeUndefined()
    expect(renameNews(start(), 'ies-awards-2026', 'Other').slug).toBe('ies-awards-2026')
    expect(renameNews(draft, slug, '').draft).toEqual(draft)
    const blank = findNews(draft, slug)
    if (!blank) throw new Error('new article missing')
    expect(removeBlock(addNewsPhoto(blank, photo), 0).body).toEqual([
      { type: 'image', image: photo },
    ])
  })

  it('removing the cover photo drops the cover, and a photo already in the article is not added twice', () => {
    const article = findNews(start(), 'ies-awards-2026')
    if (!article) throw new Error('fixture article missing')
    const cover = article.cover
    if (!cover) throw new Error('fixture cover missing')
    expect(addNewsPhoto(article, cover).body).toHaveLength(3)

    const withSecond = addNewsPhoto(addParagraph(article), photo)
    expect(removeBlock(withSecond, 1).cover).toEqual(photo)
    expect(removeBlock(article, 1).cover).toBeUndefined()
    expect(removeBlock(article, 2).machineTranslated).toEqual(['title.en', 'body.0.text.en'])
    expect(confirmNewsTranslation(article, 'title.en').machineTranslated).toEqual([
      'body.0.text.en',
      'body.2.text.en',
    ])
    expect(moveItem([1, 2], 0, 5)).toEqual([1, 2])
    expect(setParagraph(article, 1, 'en', 'x')).toEqual(article)
    expect(setTitle(article, 'en', 'x').machineTranslated).toEqual([
      'body.0.text.en',
      'body.2.text.en',
    ])
    expect(updateNews(start(), 'missing', (item) => item)).toEqual(start())
  })
})

describe('awards', () => {
  it('T014-2 moving an award to another year changes its year and hand order', () => {
    const draft = moveAward(start(), 'cies-2014-guishui', 2023, 0)
    expect(years(draft)).toEqual([
      [2023, ['cies-2014-guishui', 'ies-2023-fangxia', 'ies-2023-museum-and-hotel']],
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

  it('an award moved to a year with no awards sits in year order; past the end of a year it goes last', () => {
    expect(years(moveAward(start(), 'cies-2014-guishui', 2024, 0))[0]).toEqual([
      2024,
      ['cies-2014-guishui'],
    ])
    expect(years(moveAward(start(), 'ies-2023-fangxia', 2010, 0)).at(-1)).toEqual([
      2010,
      ['ies-2023-fangxia'],
    ])
    expect(years(moveAward(start(), 'cies-2014-guishui', 2022, 5))[1]).toEqual([
      2022,
      ['darc-2022-fangxia', 'cies-2014-guishui'],
    ])
    expect(moveAward(start(), 'missing', 2022, 0)).toEqual(start())
    expect(updateAward(start(), 'missing', (award) => award)).toEqual(start())
  })

  it('projects link and unlink, and a new prize body starts not international', () => {
    let draft = updateAward(start(), 'cies-2014-guishui', (award) =>
      toggleProject(award, 'guishui-river'),
    )
    expect(findAward(draft, 'cies-2014-guishui')?.projects).toEqual(['guishui-river'])
    draft = updateAward(draft, 'cies-2014-guishui', (award) =>
      toggleProject(award, 'guishui-river'),
    )
    expect(findAward(draft, 'cies-2014-guishui')?.projects).toEqual([])

    const added = addBody(draft, { en: 'Lit Awards', cn: 'Lit 奖' })
    expect(added.id).toBe('lit-awards')
    expect(readAwards(added.draft).bodies.at(-1)).toMatchObject({ international: false })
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
    draft = attachPhoto(draft, 'award:cies-2014-guishui', photo)
    expect(findAward(draft, 'cies-2014-guishui')?.image).toEqual(photo)
    draft = attachPhoto(draft, 'home-photo:', photo)
    draft = attachPhoto(draft, 'designer:', photo)
    expect(readPage(draft, 'pages/home.json')).toMatchObject({
      photo,
      designer: { photo },
    })
    draft = attachPhoto(draft, 'careers:', photo)
    expect(readPage(draft, 'pages/contact.json')?.careers.photo).toEqual(photo)
    expect(attachPhoto(draft, 'unknown:x', photo)).toEqual(draft)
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
