import { describe, expect, it } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import { fileDiff, type Difference } from './diff'
import { describe as describeDiff } from './diff-words'
import { readAwards, toggleProject } from './awards'
import { addCategory, deleteCategory, listCategories, renameCategory } from './categories'
import { changes, readFile, startDraft, writeFile, type Draft } from './draft'
import {
  addPhotos,
  addProject,
  deleteProject,
  editPhoto,
  findProject,
  groupsOf,
  movePhoto,
  moveProject,
  removePhoto,
  setText,
  updateProject,
} from './editing'
import { findNews, updateNews } from './news'
import { targetFile } from './pages'
import { discardLine } from './discard'
import { changeLines, problems } from './publishing'

const fixture = readContent('tests/fixtures/content')
if (fixture.kind !== 'read') throw new Error('fixture content has links')

const start = () =>
  startDraft({
    commit: 'c'.repeat(40),
    files: Object.fromEntries(
      Object.entries(fixture.files).map(([path, text]) => [path, { version: `v-${path}`, text }]),
    ),
  })

const HOTEL = 'fangxia-hotel'
const HOTEL_FILE = `projects/${HOTEL}.json`
const NEWS_FILE = 'news/hills-of-light.json'
const photo = { id: 'abc123', width: 2400, height: 1600 }

const diffOf = (draft: Draft, path: string) =>
  fileDiff(path, readFile(startDraft(draft.base), path), readFile(draft, path))

const edited = (update: Parameters<typeof updateProject>[2]) =>
  diffOf(updateProject(start(), HOTEL, update), HOTEL_FILE)

describe('what changed in a file', () => {
  it('shows changed text as old and new, with its language', () => {
    expect(edited((item) => setText(item, 'title', 'cn', '放下'))).toEqual([
      { kind: 'text', field: 'title', side: 'cn', before: '放下酒店', after: '放下' },
    ])
  })

  it('lists photos added and removed', () => {
    const first = findProject(start(), HOTEL)?.images[1]
    const found = edited((item) => removePhoto(addPhotos(item, [photo]), first?.id ?? ''))
    expect(found).toEqual([{ kind: 'photos', field: 'images', added: [photo], removed: [first] }])
  })

  it('calls moving photos a reorder, not a removal', () => {
    expect(edited((item) => movePhoto(item, 0, 1))).toEqual([
      { kind: 'reordered', field: 'images' },
    ])
  })

  it('shows a cropped photo before and after, once', () => {
    const cover = findProject(start(), HOTEL)?.cover
    if (!cover) throw new Error('no cover')
    const cropped = { ...cover, crop: { x: 0, y: 0, width: 1000, height: 1000 } }
    expect(edited((item) => editPhoto(item, cropped))).toEqual([
      { kind: 'cropped', field: 'cover', before: cover, after: cropped },
    ])
  })

  it('shows a changed date as old and new', () => {
    const draft = updateNews(start(), 'hills-of-light', (item) => ({ ...item, date: '2024-01-02' }))
    expect(diffOf(draft, NEWS_FILE)).toEqual([
      { kind: 'date', field: 'date', before: '2023-05-15', after: '2024-01-02' },
    ])
  })

  it('names one paragraph added in the middle, not every paragraph after it', () => {
    const text = { en: 'New', cn: '新' }
    const draft = updateNews(start(), 'hills-of-light', (item) => ({
      ...item,
      body: item.body.toSpliced(1, 0, { type: 'paragraph', text }),
    }))
    expect(diffOf(draft, NEWS_FILE)).toEqual([
      { kind: 'item', field: 'body', change: 'added', name: text, photos: [] },
    ])
  })

  it('names list items by id, by text and by slug, and notices a switch and a new photo', () => {
    const award = (id: string, projects: string[]) => ({ id, name: { en: id, cn: id }, projects })
    const b = { en: 'B', cn: '乙' }
    const before = { hidden: false, awards: [award('a', ['x'])], about: [] }
    const after = {
      hidden: true,
      image: photo,
      awards: [award('b', []), award('a', ['x', 'y'])],
      about: [b],
    }
    expect(fileDiff('awards.json', before, after)).toEqual([
      { kind: 'switch', field: 'hidden', on: true },
      { kind: 'item', field: 'awards', change: 'added', name: { en: 'b', cn: 'b' }, photos: [] },
      {
        kind: 'item',
        field: 'awards.1.projects',
        change: 'added',
        name: 'y',
        photos: [],
        within: { en: 'a', cn: 'a' },
      },
      { kind: 'item', field: 'about', change: 'added', name: b, photos: [] },
      { kind: 'photo', field: 'image', before: undefined, after: photo },
    ])
  })

  it('calls a moved paragraph a reorder, and a paragraph swapped for a photo a removal and an addition', () => {
    const one = { type: 'paragraph', text: { en: '1', cn: '一' } }
    const two = { type: 'paragraph', text: { en: '2', cn: '二' } }
    const shot = { type: 'image', image: photo }
    expect(fileDiff('news/a.json', { body: [one, two] }, { body: [two, one] })).toEqual([
      { kind: 'reordered', field: 'body' },
    ])
    expect(fileDiff('news/a.json', { body: [one] }, { body: [shot] })).toEqual([
      { kind: 'item', field: 'body', change: 'removed', name: one.text, photos: [] },
      { kind: 'item', field: 'body', change: 'added', photos: [photo] },
    ])
  })

  it('shows replaced and removed photos, filled-in and cleared text, and edited lines of a list', () => {
    const other = { ...photo, id: 'def456' }
    const before = {
      cover: photo,
      image: other,
      bio: ['a', 'b'],
      about: [{ en: 'x', cn: '甲' }],
      caption: { en: 'c', cn: '' },
    }
    const after = { cover: other, bio: ['a', 'c'], about: [{ en: 'y', cn: '甲' }], email: 'm@x' }
    expect(fileDiff('pages/home.json', before, after)).toEqual([
      { kind: 'photo', field: 'cover', before: photo, after: other },
      { kind: 'photo', field: 'image', before: other, after: undefined },
      { kind: 'text', field: 'bio.1', before: 'b', after: 'c' },
      { kind: 'text', field: 'about.0', side: 'en', before: 'x', after: 'y' },
      { kind: 'text', field: 'caption', side: 'en', before: 'c', after: '' },
      { kind: 'text', field: 'email', before: '', after: 'm@x' },
    ])
  })

  it('pairs an edited paragraph with the one it most resembles', () => {
    const a = { type: 'paragraph', text: { en: 'Apples', cn: '苹果' } }
    const b = { type: 'paragraph', text: { en: 'Bananas', cn: '香蕉' } }
    const edited = { type: 'paragraph', text: { en: 'Bananas, ripe', cn: '香蕉' } }
    expect(fileDiff('news/a.json', { body: [a, b] }, { body: [edited] })).toEqual([
      { kind: 'item', field: 'body', change: 'removed', name: a.text, photos: [] },
      { kind: 'text', field: 'body.0.text', side: 'en', before: 'Bananas', after: 'Bananas, ripe' },
    ])
  })

  it('notes a machine translation that was checked', () => {
    const before = { machineTranslated: ['title.en'] }
    expect(fileDiff(HOTEL_FILE, before, { machineTranslated: [] })).toEqual([
      { kind: 'confirmed', field: 'title', side: 'en' },
    ])
  })

  it('calls any change to the project order a reorder', () => {
    const order = { '2024': ['a', 'b'] }
    expect(fileDiff('order.json', order, order)).toEqual([])
    expect(fileDiff('order.json', order, { '2024': ['b', 'a'] })).toEqual([
      { kind: 'reordered', field: '' },
    ])
  })

  it('shows a deleted project as one item with its name and photos', () => {
    const before = findProject(start(), HOTEL)
    const [found] = diffOf(deleteProject(start(), HOTEL), HOTEL_FILE)
    expect(found).toMatchObject({ kind: 'item', change: 'removed', name: before?.title })
    expect(found?.kind === 'item' && found.photos.length).toBe(before?.images.length)
  })
})

describe('what changed, in words', () => {
  const found: Difference[] = [
    { kind: 'text', field: 'title', side: 'en', before: '', after: 'Hall' },
    { kind: 'text', field: 'category', before: 'commercial', after: 'hospitality' },
    { kind: 'date', field: 'date', before: '2026-09-08', after: '' },
    { kind: 'switch', field: 'hidden', on: false },
    { kind: 'switch', field: 'international', on: true },
    {
      kind: 'text',
      field: 'awards.0.result',
      before: 'won',
      after: 'shortlisted',
      within: { en: 'IES', cn: 'IES 奖' },
    },
    { kind: 'cropped', field: 'cover', before: photo, after: photo },
    { kind: 'photo', field: 'zzz', before: photo, after: undefined },
    { kind: 'photos', field: 'images', added: [photo], removed: [] },
    { kind: 'reordered', field: 'images' },
    { kind: 'confirmed', field: 'title', side: 'cn' },
    { kind: 'item', field: 'awards.0.projects', change: 'removed', name: HOTEL, photos: [] },
    { kind: 'item', field: 'body', change: 'added', photos: [photo] },
    { kind: 'item', field: '', change: 'added', name: { en: 'Hall', cn: '' }, photos: [] },
  ]
  const names = {
    hospitality: { en: 'Hospitality', cn: '酒店' },
    [HOTEL]: { en: 'Fangxia', cn: '放下' },
  }

  it('labels each change with its field and language and writes out names and dates', () => {
    expect(describeDiff('projects/a.json', found, 'cn', names)).toEqual([
      { kind: 'text', label: '名称（英文）', before: '（空）', after: 'Hall' },
      { kind: 'text', label: '分类', before: 'commercial', after: '酒店' },
      { kind: 'text', label: '日期', before: '2026年9月8日', after: '（空）' },
      { kind: 'note', label: '', text: '显示在网站上', photos: [] },
      { kind: 'note', label: '', text: '国际奖项：是', photos: [] },
      { kind: 'text', label: 'IES 奖 · 结果', before: '获奖', after: '入围' },
      { kind: 'photo', label: '封面 · 裁剪和旋转', before: photo, after: photo },
      { kind: 'photo', label: '', before: photo, after: undefined },
      { kind: 'photos', label: '照片', added: [photo], removed: [] },
      { kind: 'note', label: '照片', text: '顺序改了', photos: [] },
      { kind: 'note', label: '名称（中文）', text: '已确认翻译', photos: [] },
      { kind: 'note', label: '', text: '删掉的：放下', photos: [] },
      { kind: 'note', label: '', text: '新加的', photos: [photo] },
      { kind: 'note', label: '', text: '新加的：Hall', photos: [] },
    ])
    expect(describeDiff('projects/a.json', found.slice(0, 1), 'en', names)[0]).toMatchObject({
      label: 'Name (English)',
      before: '(empty)',
    })
  })
})

describe('discarding one change', () => {
  it('knows which file each photo upload is for, so its upload can be dropped', () => {
    expect(
      [
        HOTEL,
        'news:a',
        'award:b',
        'slide:',
        'home-photo:',
        'designer:',
        'office:c',
        'careers:',
        'x:y',
      ].map(targetFile),
    ).toEqual([
      HOTEL_FILE,
      'news/a.json',
      'awards.json',
      'pages/home.json',
      'pages/home.json',
      'pages/home.json',
      'offices.json',
      'pages/contact.json',
      undefined,
    ])
  })

  it('puts that item back to what the website shows and keeps the others', () => {
    const draft = updateNews(
      updateProject(start(), HOTEL, (item) => setText(item, 'title', 'en', 'X')),
      'hills-of-light',
      (item) => ({ ...item, date: '2024-01-02' }),
    )
    const [line] = changeLines(draft).filter(({ path }) => path === HOTEL_FILE)
    if (!line) throw new Error('no line')
    const left = discardLine(draft, line)
    expect(changes(left).map(({ path }) => path)).toEqual([NEWS_FILE])
    expect(findNews(left, 'hills-of-light')?.date).toBe('2024-01-02')
    const [news] = changeLines(left)
    expect(news && changes(discardLine(left, news))).toEqual([])
  })

  it('takes a new project out of the project order too', () => {
    const added = addProject(start(), 'hospitality')
    const [line] = changeLines(added.draft)
    if (!line) throw new Error('no line')
    expect(changes(discardLine(added.draft, line))).toEqual([])
  })

  const lineFor = (draft: Draft, path: string) => {
    const line = changeLines(draft).find((item) => item.path === path)
    if (!line) throw new Error(`no line for ${path}`)
    return line
  }

  it('keeps everything publishable when the order, an award or a slide is undone on its own', () => {
    const moved = moveProject(start(), HOTEL, 2024, 0)
    expect(problems(discardLine(moved, lineFor(moved, 'order.json')))).toEqual([])
    const deleted = deleteProject(start(), HOTEL)
    for (const path of ['awards.json', 'pages/home.json'])
      expect(problems(discardLine(deleted, lineFor(deleted, path)))).toEqual([])
  })

  it('keeps a reorder when an edit to one of the reordered projects is undone', () => {
    const draft = updateProject(moveProject(start(), 'taibai-valley', 2023, 0), HOTEL, (item) =>
      setText(item, 'title', 'en', 'X'),
    )
    const left = discardLine(draft, lineFor(draft, HOTEL_FILE))
    expect(changes(left).map(({ path }) => path)).toEqual(['order.json'])
  })

  it('takes a new project off the awards it was linked to', () => {
    const added = addProject(start(), 'hospitality')
    const draft = writeFile(added.draft, 'awards.json', {
      ...readAwards(added.draft),
      awards: readAwards(added.draft).awards.map((award, index) =>
        index === 0 ? toggleProject(award, added.slug) : award,
      ),
    })
    expect(changes(discardLine(draft, lineFor(draft, `projects/${added.slug}.json`)))).toEqual([])
  })

  it('keeps a new category that a project uses when the categories are undone', () => {
    const added = addCategory(start())
    const named = renameCategory(
      renameCategory(added.draft, added.id, 'en', 'Spa'),
      added.id,
      'cn',
      '水疗',
    )
    const renamed = renameCategory(named, 'commercial', 'en', 'Offices')
    const draft = updateProject(renamed, HOTEL, (item) => ({ ...item, category: added.id }))
    const left = discardLine(draft, lineFor(draft, 'categories.json'))
    expect(problems(left)).toEqual([])
    expect(listCategories(left).map(({ id }) => id)).toContain(added.id)
  })

  it('brings back the category of a deleted project whose category was deleted too', () => {
    const gone = deleteCategory(deleteProject(start(), 'lakeside-office'), 'commercial')
    if (gone === 'in-use') throw new Error('commercial still in use')
    const left = discardLine(gone, lineFor(gone, 'projects/lakeside-office.json'))
    expect(problems(left)).toEqual([])
    expect(changes(left).map(({ path }) => path)).toEqual([])
  })

  it('puts back a deleted project that no award or slide pointed to', () => {
    const draft = deleteProject(start(), 'lakeside-office')
    const [line] = changeLines(draft)
    if (!line) throw new Error('no line')
    expect(changes(discardLine(draft, line))).toEqual([])
  })

  it('puts a deleted project back in its year and place', () => {
    const draft = moveProject(deleteProject(start(), HOTEL), 'taibai-valley', 2023, 0)
    const line = changeLines(draft).find(({ path }) => path === HOTEL_FILE)
    if (!line) throw new Error('no line')
    const left = discardLine(draft, line)
    expect(changes(left).map(({ path }) => path)).toEqual([])
    expect(groupsOf(left)).toEqual(groupsOf(start()))
  })
})
