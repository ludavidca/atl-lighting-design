import { describe, expect, it } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import { fileDiff } from './diff'
import { changes, readFile, startDraft, type Draft } from './draft'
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
import { changeLines, discardLine } from './publishing'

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

  it('shows a deleted project as one item with its name and photos', () => {
    const before = findProject(start(), HOTEL)
    const [found] = diffOf(deleteProject(start(), HOTEL), HOTEL_FILE)
    expect(found).toMatchObject({ kind: 'item', change: 'removed', name: before?.title })
    expect(found?.kind === 'item' && found.photos.length).toBe(before?.images.length)
  })
})

describe('discarding one change', () => {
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
  })

  it('takes a new project out of the project order too', () => {
    const added = addProject(start(), 'hospitality')
    const [line] = changeLines(added.draft)
    if (!line) throw new Error('no line')
    expect(changes(discardLine(added.draft, line))).toEqual([])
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
