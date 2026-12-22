import { afterEach, describe, expect, it, vi } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import { validateContent } from '../../../../shared/schema/validate'
import {
  addAward,
  awardsByYear,
  deleteAward,
  deleteBody,
  findAward,
  giveNewBody,
  moveAward,
  newBodyProblems,
  readAwards,
  toggleProject,
  updateAward,
  updateBody,
} from './awards'
import {
  changes,
  draftSnapshot,
  draftTexts,
  keepLaterEdits,
  startDraft,
  writeFile,
  type Draft,
} from './draft'
import { addProject, deleteProject, findProject, renameProject } from './editing'
import {
  addNews,
  addNewsPhoto,
  addParagraph,
  confirmNewsTranslation,
  deleteNews,
  findNews,
  listNews,
  localDay,
  moveBlock,
  removeBlock,
  renameNews,
  setParagraph,
  setTitle,
  updateNews,
} from './news'
import {
  addOffice,
  attachPhoto,
  editPhotoEverywhere,
  readPage,
  setCareers,
  setDesigner,
  toggleSlideProject,
  updatePage,
} from './pages'
import { publishedBy, restoreDraft, summarise } from './restore'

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
  awardsByYear(readAwards(draft).awards).map(({ year, items }) => [year, items.map((a) => a.id)])

function attach(draft: Draft, target: string): Draft {
  const next = attachPhoto(draft, target, photo)
  if (next === 'gone') throw new Error(`${target} is gone`)
  return next
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('news', () => {
  it('today is the day on this computer, not in Greenwich', () => {
    vi.stubEnv('TZ', 'Asia/Shanghai')
    expect(localDay(new Date('2026-07-18T23:30:00Z'))).toBe('2026-07-19')
  })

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
  })

  it('removing the cover photo makes the next photo the cover, or leaves none', () => {
    const article = findNews(start(), 'ies-awards-2026')
    if (!article) throw new Error('fixture article missing')
    expect(removeBlock(article, 1).cover).toBeUndefined()
    expect(removeBlock(addNewsPhoto(addParagraph(article), photo), 1).cover).toEqual(photo)
  })

  it('uploading a photo the article already has does not show it twice', () => {
    const article = findNews(start(), 'ies-awards-2026')
    if (!article?.cover) throw new Error('fixture article or cover missing')
    expect(addNewsPhoto(article, article.cover)).toEqual(article)
  })

  it('confirming a translation clears only its mark', () => {
    const article = findNews(start(), 'ies-awards-2026')
    if (!article) throw new Error('fixture article missing')
    expect(confirmNewsTranslation(article, 'title.en').machineTranslated).toEqual([
      'body.0.text.en',
      'body.2.text.en',
    ])
  })
})

describe('removing something new while its publish is being sent', () => {
  const live = (sent: Draft) => ({ ...draftSnapshot(sent), commit: 'd'.repeat(40) })

  it('deletes the article or project that just went live', () => {
    const article = addNews(start(), '2026-12-14')
    const { draft: sent, slug } = addProject(article.draft, 'commercial')
    const later = deleteProject(deleteNews(sent, article.slug), slug)
    const next = keepLaterEdits(sent, later, live(sent))
    expect(findNews(next, article.slug)).toBeUndefined()
    expect(findProject(next, slug)).toBeUndefined()
    expect(
      changes(next)
        .filter((change) => change.text === null)
        .map((change) => change.path),
    ).toEqual([`news/${article.slug}.json`, `projects/${slug}.json`])
  })

  it('renames it instead of leaving two', () => {
    const article = addNews(start(), '2026-12-14')
    const { draft: sent, slug } = addProject(article.draft, 'commercial')
    const renamed = renameNews(sent, article.slug, 'Studio').draft
    const next = keepLaterEdits(sent, renameProject(renamed, slug, 'Lake').draft, live(sent))
    expect(listNews(next)).toHaveLength(listNews(sent).length)
    expect(findNews(next, 'studio')).toBeDefined()
    expect(findProject(next, slug)).toBeUndefined()
    expect(findProject(next, 'lake')).toBeDefined()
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

  it('the very first award and body can be added to a website with none', () => {
    const { draft, id } = addAward(writeFile(start(), 'awards.json', null), 2026)
    const named = giveNewBody(draft, id, { en: 'IES', cn: 'IES 奖' })
    expect(years(named)).toEqual([[2026, [id]]])
    expect(findAward(named, id)?.body).toBe('ies')
  })

  it('marking a body international changes only that body', () => {
    const bodies = readAwards(
      updateBody(start(), 'cies', (body) => ({ ...body, international: true })),
    ).bodies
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
  })

  it('projects link and unlink', () => {
    let draft = updateAward(start(), 'cies-2014-guishui', (award) =>
      toggleProject(award, 'guishui-river'),
    )
    expect(findAward(draft, 'cies-2014-guishui')?.projects).toEqual(['guishui-river'])
    draft = updateAward(draft, 'cies-2014-guishui', (award) =>
      toggleProject(award, 'guishui-river'),
    )
    expect(findAward(draft, 'cies-2014-guishui')?.projects).toEqual([])
  })

  it('a new body needs both names, starts not international, and cannot go while it has awards', () => {
    expect(newBodyProblems(start(), { en: 'Lit Awards', cn: '' })).toEqual({
      cn: { en: 'Required', cn: '必填' },
    })
    const name = { en: 'Lit Awards', cn: 'Lit 奖' }
    expect(newBodyProblems(start(), name)).toEqual({})

    const draft = giveNewBody(start(), 'cies-2014-guishui', name)
    expect(findAward(draft, 'cies-2014-guishui')?.body).toBe('lit-awards')
    expect(readAwards(draft).bodies.at(-1)).toMatchObject({ name, international: false })
    expect(deleteBody(draft, 'lit-awards')).toBe('in-use')
    const without = deleteBody(draft, 'cies')
    if (without === 'in-use') throw new Error('cies has no awards left')
    expect(readAwards(without).bodies.map((body) => body.id)).not.toContain('cies')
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

  it('a phone number can be typed one character at a time, spaces included', () => {
    let page = readPage(start(), 'pages/contact.json')
    if (!page) throw new Error('fixture contact page missing')
    page = setCareers(page, 'phone', '')
    expect(page.careers).not.toHaveProperty('phone')
    for (const key of '+86 21 5555') {
      page = setCareers(page, 'phone', `${page.careers.phone ?? ''}${key}`)
    }
    expect(page.careers.phone).toBe('+86 21 5555')
  })

  it('undoing an edit by hand leaves nothing to publish', () => {
    const home = readPage(start(), 'pages/home.json')
    const contact = readPage(start(), 'pages/contact.json')
    if (!home || !contact) throw new Error('fixture pages missing')
    const { slides, designer } = home
    const project = slides[0]?.project ?? 'fangxia-hotel'
    const email = contact.careers.email ?? ''

    let draft = updatePage(start(), 'pages/home.json', (page) =>
      setDesigner(toggleSlideProject(page, 0, project), 'name', 'en', 'Someone'),
    )
    draft = updatePage(draft, 'pages/contact.json', (page) => setCareers(page, 'email', ''))
    expect(changes(draft)).toHaveLength(2)
    draft = updatePage(draft, 'pages/home.json', (page) =>
      setDesigner(toggleSlideProject(page, 0, project), 'name', 'en', designer.name.en),
    )
    draft = updatePage(draft, 'pages/contact.json', (page) => setCareers(page, 'email', email))
    expect(changes(draft)).toEqual([])
  })

  it('an optional designer text goes when both languages are emptied; a required one stays to be filled in', () => {
    let draft = start()
    for (const field of ['role', 'bio'] as const)
      for (const side of ['en', 'cn'] as const)
        draft = updatePage(draft, 'pages/home.json', (page) => setDesigner(page, field, side, ''))
    const designer = readPage(draft, 'pages/home.json')?.designer
    expect(designer).not.toHaveProperty('role')
    expect(designer?.bio).toEqual({ en: '', cn: '' })
  })
})

describe('photos', () => {
  it('an upload lands where it was started: article gallery and cover, office, slideshow', () => {
    const added = addNews(start(), '2026-12-14')
    const { slug } = added
    let { draft } = added
    draft = attach(draft, `news:${slug}`)
    expect(findNews(draft, slug)?.cover).toEqual(photo)
    expect(findNews(draft, slug)?.body.at(-1)).toEqual({ type: 'image', image: photo })

    draft = attach(draft, 'fangxia-hotel')
    expect(findProject(draft, 'fangxia-hotel')?.images.at(-1)).toEqual(photo)
    draft = attach(draft, 'office:calgary')
    expect(readPage(draft, 'offices.json')?.at(-1)?.photo).toEqual(photo)
    draft = attach(draft, 'slide:')
    expect(readPage(draft, 'pages/home.json')?.slides.at(-1)).toEqual({ image: photo })
    draft = attach(draft, 'award:cies-2014-guishui')
    expect(findAward(draft, 'cies-2014-guishui')?.image).toEqual(photo)
    draft = attach(draft, 'home-photo:')
    draft = attach(draft, 'designer:')
    expect(readPage(draft, 'pages/home.json')).toMatchObject({
      photo,
      designer: { photo },
    })
    draft = attach(draft, 'careers:')
    expect(readPage(draft, 'pages/contact.json')?.careers.photo).toEqual(photo)
  })

  it('an upload is not lost quietly when what it was for has been deleted', () => {
    for (const target of ['news:gone', 'award:gone', 'office:gone', 'gone'])
      expect(attachPhoto(start(), target, photo)).toBe('gone')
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
