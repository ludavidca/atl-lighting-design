import { describe, expect, it } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import { validateContent } from '../../../../shared/schema/validate'
import {
  changes,
  draftSnapshot,
  draftTexts,
  keepLaterEdits,
  readFile,
  rebase,
  serialise,
  startDraft,
  writeFile,
  type Draft,
} from './draft'
import {
  addCategory,
  deleteCategory,
  listCategories,
  moveCategory,
  renameCategory,
  settleCategoryId,
} from './categories'
import {
  addPhotos,
  addProject,
  confirmTranslation,
  deleteProject,
  editPhoto,
  findProject,
  findProjects,
  groupsOf,
  listProjects,
  missingLanguage,
  projectState,
  moveProject,
  movePhoto,
  removePhoto,
  renameProject,
  setCover,
  setText,
  updateProject,
} from './editing'
import {
  afterPublish,
  canPublish,
  changeLines,
  fieldProblems,
  missingByFile,
  isWaiting,
  problemFor,
  publishClock,
  problems,
} from './publishing'
import { photoId, restoreJobs, screenFiles } from './uploads'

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
const years = (draft: Draft) =>
  groupsOf(draft).map(({ year, projects }) => [year, projects.map((project) => project.slug)])
const project = (draft: Draft, slug: string) => {
  const found = findProject(draft, slug)
  if (!found) throw new Error(`no project ${slug}`)
  return found
}
const blank = () => {
  const { cover: _cover, ...rest } = project(start(), 'lakeside-office')
  return { ...rest, images: [] }
}
const photo = (id: string) => ({ id, width: 3000, height: 2000 })

describe('draft', () => {
  it('sends only real changes, each with the version it started from', () => {
    const draft = start()
    const site = readFile(draft, 'pages/site.json') as { footer: { en: string; cn: string } }
    const same = writeFile(draft, 'pages/site.json', structuredClone(site))
    expect(changes(same)).toEqual([])

    const edited = writeFile(same, 'pages/site.json', {
      ...site,
      footer: { ...site.footer, en: 'New' },
    })
    const [change] = changes(edited)
    expect(changes(edited)).toHaveLength(1)
    expect(change?.version).toBe('v-pages/site.json')
    expect(change?.text).toContain('"New"')
  })

  it('loading again keeps unpublished edits on their old versions, takes new versions for the rest, and drops edits already live', () => {
    const lake = 'projects/lakeside-office.json'
    const edited = updateProject(
      updateProject(start(), 'lakeside-office', (item) => setText(item, 'title', 'en', 'Lake')),
      'bodu-east-lane',
      (item) => setText(item, 'title', 'en', 'Bodu'),
    )
    const later = (path: string) => ({ version: `w-${path}`, text: fixture.files[path] ?? '' })
    const bodu = 'projects/bodu-east-lane.json'
    const fresh = {
      commit: 'd'.repeat(40),
      files: {
        ...Object.fromEntries(Object.keys(fixture.files).map((path) => [path, later(path)])),
        [bodu]: { version: 'w-bodu', text: serialise(readFile(edited, bodu)) },
      },
    }
    const next = rebase(edited, fresh)
    expect(changes(next).map((change) => [change.path, change.version])).toEqual([
      [lake, `v-${lake}`],
    ])
    expect(next.base.files['order.json']?.version).toBe('w-order.json')
    expect(rebase(undefined, fresh).base).toBe(fresh)
  })

  it('loading again keeps a new file and a deletion until they are live', () => {
    const news = 'news/ies-awards-2026.json'
    const added = addProject(start(), 'commercial')
    const edited = writeFile(writeFile(added.draft, news, null), 'nothing.json', null)
    expect(
      changes(edited)
        .map((change) => change.path)
        .sort(),
    ).toEqual([news, 'order.json', 'projects/new-project.json'].sort())
    const { [news]: _gone, ...rest } = start().base.files
    const next = rebase(edited, { commit: 'd'.repeat(40), files: rest })
    expect(changes(next).map((change) => change.path)).not.toContain(news)
    expect(changes(next).map((change) => change.path)).toContain('projects/new-project.json')
  })

  it('after a publish, keeps only the edits made while it was sending', () => {
    const sent = updateProject(start(), 'lakeside-office', (item) =>
      setText(item, 'title', 'en', 'Lake'),
    )
    const current = updateProject(sent, 'bodu-east-lane', (item) =>
      setText(item, 'title', 'en', 'Bodu'),
    )
    const fresh = { commit: 'd'.repeat(40), files: start().base.files }
    const shown = draftSnapshot(current)
    expect(JSON.parse(shown.files['projects/bodu-east-lane.json']?.text ?? '{}')).toMatchObject({
      title: { en: 'Bodu' },
    })
    expect(
      draftSnapshot(addProject(start(), 'commercial').draft).files['projects/new-project.json']
        ?.version,
    ).toBe('')
    const next = keepLaterEdits(sent, current, fresh)
    expect(changes(next).map((change) => change.path)).toEqual(['projects/bodu-east-lane.json'])
    expect(next.base.commit).toBe(fresh.commit)

    const again = updateProject(current, 'lakeside-office', (item) =>
      setText(item, 'title', 'en', 'Lake again'),
    )
    const mine = draftSnapshot(sent)
    const lake = 'projects/lakeside-office.json'
    const published = {
      commit: 'e'.repeat(40),
      files: { ...mine.files, [lake]: { version: 'v-mine', text: mine.files[lake]?.text ?? '' } },
    }
    const rebased = keepLaterEdits(sent, again, published)
    expect(changes(rebased).find((change) => change.path === lake)?.version).toBe('v-mine')
  })
})

describe('projects by year', () => {
  it('lists no-year projects first, then newest year, in the hand order', () => {
    expect(years(start()).slice(0, 3)).toEqual([
      [null, ['han-culture-museum']],
      [2025, ['bodu-east-lane', 'huishan-ancient-town']],
      [2024, ['jiangning-citizen-center']],
    ])
  })

  it('moving onto another year changes the year and the order, and still validates', () => {
    const moved = moveProject(start(), 'bodu-east-lane', 2024, 1)
    expect(findProject(moved, 'bodu-east-lane')?.year).toBe(2024)
    expect(years(moved)[1]).toEqual([2025, ['huishan-ancient-town']])
    expect(years(moved)[2]).toEqual([2024, ['jiangning-citizen-center', 'bodu-east-lane']])
    expect(valid(moved)).toEqual([])
    expect(changeLines(moved).map((line) => line.path)).toContain('order.json')
    const added = addProject(start(), 'commercial').draft
    expect(changeLines(added).map((line) => line.path)).not.toContain('order.json')
    expect(
      changeLines(moveProject(added, 'bodu-east-lane', 2024, 1)).map((line) => line.path),
    ).toContain('order.json')

    const undated = moveProject(moved, 'bodu-east-lane', null, 1)
    expect(findProject(undated, 'bodu-east-lane')?.year).toBeUndefined()
    expect(years(undated)[0]).toEqual([null, ['han-culture-museum', 'bodu-east-lane']])
    expect(valid(undated)).toEqual([])

    const dated = moveProject(undated, 'han-culture-museum', 2026, 0)
    expect(years(dated)[1]).toEqual([2026, ['han-culture-museum']])
    expect(valid(dated)).toEqual([])
  })
})

describe('adding, renaming, hiding and deleting projects', () => {
  it('a new project goes under No year and takes its address from its English name until published', () => {
    const added = addProject(start(), 'hospitality')
    expect(years(added.draft)[0]?.[1]).toContain(added.slug)
    expect(changes(deleteProject(added.draft, added.slug)).map((change) => change.path)).toEqual([])

    const renamed = renameProject(added.draft, added.slug, 'Lakeside Office')
    expect(renamed.slug).toBe('lakeside-office-2')
    expect(renameProject(added.draft, added.slug, 'Commercial').slug).toBe('commercial-2')
    expect(findProject(renamed.draft, added.slug)).toBeUndefined()
    expect(years(renamed.draft)[0]?.[1]).toContain('lakeside-office-2')
    expect(changes(renamed.draft).map((change) => change.path)).not.toContain(
      `projects/${added.slug}.json`,
    )

    expect(renameProject(start(), 'lakeside-office', 'Other').slug).toBe('lakeside-office')
  })

  it('hiding keeps the project; deleting removes its file, its order entry and its award and slide links', () => {
    const hidden = updateProject(start(), 'fangxia-hotel', (project) => ({
      ...project,
      hidden: true,
    }))
    expect(findProject(hidden, 'fangxia-hotel')?.hidden).toBe(true)

    const deleted = deleteProject(start(), 'fangxia-hotel')
    expect(changes(deleted)).toContainEqual({
      path: 'projects/fangxia-hotel.json',
      version: 'v-projects/fangxia-hotel.json',
      text: null,
    })
    expect(JSON.stringify(readFile(deleted, 'awards.json'))).not.toContain('fangxia-hotel')
    expect(valid(deleted)).toEqual([])
    expect(changeLines(deleted)).toEqual([
      { path: 'projects/fangxia-hotel.json', kind: 'deleted', project: 'fangxia-hotel' },
      { path: 'awards.json', kind: 'edited' },
      { path: 'pages/home.json', kind: 'edited' },
    ])
  })
})

describe('the project list', () => {
  it('finds by category and by name or place in either language, and marks what is not live yet', () => {
    const all = listProjects(start())
    expect(
      findProjects(all, 'hospitality', '').every((project) => project.category === 'hospitality'),
    ).toBe(true)
    expect(findProjects(all, null, '郑州').map((project) => project.slug)).toEqual([
      'bodu-east-lane',
    ])

    const added = addProject(start(), 'hospitality')
    const edited = updateProject(added.draft, 'bodu-east-lane', (project) =>
      setText(project, 'title', 'en', ''),
    )
    expect(projectState(edited, added.slug)).toBe('new')
    expect(projectState(edited, 'bodu-east-lane')).toBe('changed')
    expect(projectState(edited, 'fangxia-hotel')).toBe('live')
    expect(missingLanguage(project(edited, 'bodu-east-lane'))).toBe('en')
    const noChinese = setText(project(start(), 'fangxia-hotel'), 'location', 'cn', '')
    expect(missingLanguage(noChinese)).toBe('cn')
    expect(missingLanguage(project(start(), 'fangxia-hotel'))).toBeUndefined()
    expect(updateProject(start(), 'missing', (item) => item).edits).toEqual({})
  })
})

describe('text and machine translation', () => {
  it('editing or confirming a machine-translated field clears only its mark', () => {
    const marked = {
      ...project(start(), 'lakeside-office'),
      machineTranslated: ['title.en', 'location.en'],
    }
    expect(setText(marked, 'title', 'en', 'Lake Office').machineTranslated).toEqual(['location.en'])
    expect(confirmTranslation(marked, 'location.en').machineTranslated).toEqual(['title.en'])
    expect(
      confirmTranslation(project(start(), 'fangxia-hotel'), 'title.en').machineTranslated,
    ).toEqual([])
  })

  it('the address can be confirmed, edited and emptied like the other text', () => {
    const marked = {
      ...project(start(), 'lakeside-office'),
      address: { en: '1 Lake Road', cn: '湖路1号' },
      machineTranslated: ['address.en', 'address.cn'],
    }
    expect(confirmTranslation(marked, 'address.en').machineTranslated).toEqual(['address.cn'])
    const emptied = setText(setText(marked, 'address', 'en', ''), 'address', 'cn', '')
    expect(emptied.address).toBeUndefined()
    expect(emptied.machineTranslated).toEqual([])
  })

  it('an emptied description is removed, and a half-written one names the missing language', () => {
    const draft = start()
    const cleared = updateProject(draft, 'bodu-east-lane', (project) =>
      setText(setText(project, 'description', 'en', ''), 'description', 'cn', ''),
    )
    expect(findProject(cleared, 'bodu-east-lane')?.description).toBeUndefined()

    const half = updateProject(cleared, 'bodu-east-lane', (project) =>
      setText(project, 'description', 'en', 'Lit'),
    )
    const found = fieldProblems(problems(half), 'projects/bodu-east-lane.json')
    expect(problemFor(found, 'description')).toEqual({ en: 'Required', cn: '必填' })

    const noPlace = updateProject(cleared, 'bodu-east-lane', (project) =>
      setText(setText(project, 'location', 'en', ''), 'location', 'cn', ''),
    )
    expect(missingByFile(problems(noPlace))).toEqual([
      {
        file: 'projects/bodu-east-lane.json',
        fields: ['location.cn', 'location.en'],
      },
    ])
    expect(
      missingByFile([
        { file: 'a.json', field: 'title.en', message: { en: '', cn: '' } },
        { file: 'a.json', field: 'images', message: { en: '', cn: '' } },
        { file: 'a.json', field: 'title.cn', message: { en: '', cn: '' } },
        { file: 'a.json', field: 'title.en', message: { en: '', cn: '' } },
      ]),
    ).toEqual([{ file: 'a.json', fields: ['title.cn', 'title.en', 'images'] }])
  })
})

describe('photos', () => {
  it('the first photo is the cover until another is chosen; removing the cover falls back to the first', () => {
    const project = addPhotos(blank(), [photo('a'), photo('b'), photo('a')])
    expect(project.images.map((image) => image.id)).toEqual(['a', 'b'])
    expect(project.cover?.id).toBe('a')

    const reordered = setCover(movePhoto(project, 1, 0), 'b')
    expect(reordered.images.map((image) => image.id)).toEqual(['b', 'a'])
    expect(removePhoto(reordered, 'b').cover?.id).toBe('a')
    expect(removePhoto(reordered, 'a').cover?.id).toBe('b')
    expect(removePhoto(removePhoto(reordered, 'a'), 'b').cover).toBeUndefined()
    expect(setCover(reordered, 'missing')).toBe(reordered)
  })

  it('a crop or focus point belongs to the photo, so the cover changes with it', () => {
    const project = addPhotos(blank(), [photo('a'), photo('b')])
    const focused = editPhoto(project, { ...photo('a'), focus: { x: 0.2, y: 0.8 } })
    expect(focused.cover?.focus).toEqual({ x: 0.2, y: 0.8 })
    expect(focused.images.map((image) => image.focus)).toEqual([{ x: 0.2, y: 0.8 }, undefined])
    expect(editPhoto(blank(), photo('a')).cover).toBeUndefined()
  })

  it('a photo id is the hash of its bytes, so the same photo gets the same id', async () => {
    const bytes = (text: string) => new TextEncoder().encode(text).buffer
    expect(await photoId(bytes('one'))).toBe(await photoId(bytes('one')))
    expect(await photoId(bytes('one'))).not.toBe(await photoId(bytes('two')))
    expect(await photoId(bytes('one'))).toMatch(/^[0-9a-f]{64}$/)
  })

  it('refuses HEIC, other types and files over 30 MB by name, and marks unfinished uploads after a reload', () => {
    const file = (name: string, type: string, size = 1000) => ({ name, type, size })
    const { accepted, refused } = screenFiles([
      file('a.jpg', 'image/jpeg'),
      file('b.heic', 'image/heic'),
      file('c.gif', 'image/gif'),
      file('d.tif', 'image/tiff', 31 * 1024 * 1024),
    ])
    expect(accepted.map((item) => item.name)).toEqual(['a.jpg'])
    expect(refused).toEqual([
      { name: 'b.heic', problem: 'photo-heic' },
      { name: 'c.gif', problem: 'photo-type' },
      { name: 'd.tif', problem: 'photo-too-large' },
    ])
    const job = { key: 'k', project: 'p', name: 'a.jpg', progress: 40 }
    expect(
      restoreJobs([
        { ...job, stage: 'uploading' },
        { ...job, stage: 'failed' },
      ]).map((item) => item.stage),
    ).toEqual(['interrupted', 'failed'])
  })
})

describe('categories', () => {
  it('works from content with no categories yet', () => {
    const empty = startDraft({ commit: 'c'.repeat(40), files: {} })
    expect(listCategories(empty)).toEqual([])
    const added = addCategory(empty)
    expect(listCategories(settleCategoryId(added.draft, added.id))).toHaveLength(1)
  })

  it('refuses to delete a category in use, deletes an empty one, and reorders', () => {
    const draft = start()
    expect(deleteCategory(draft, 'hospitality')).toBe('in-use')

    const added = addCategory(draft)
    const named = settleCategoryId(
      renameCategory(added.draft, added.id, 'en', 'Public Spaces'),
      added.id,
    )
    expect(listCategories(named).at(-1)?.id).toBe('public-spaces')
    expect(settleCategoryId(named, 'hospitality')).toBe(named)

    const moved = moveCategory(named, listCategories(named).length - 1, 0)
    expect(listCategories(moved)[0]?.id).toBe('public-spaces')
    const gone = deleteCategory(moved, 'public-spaces')
    expect(gone !== 'in-use' && listCategories(gone).map((item) => item.id)).not.toContain(
      'public-spaces',
    )
  })
})

describe('publishing', () => {
  it('a conflict keeps the draft and names the files; a publish waits for the build', () => {
    expect(afterPublish({ outcome: 'changed-elsewhere', files: ['order.json'] }, 1)).toEqual({
      kind: 'conflict',
      files: ['order.json'],
    })
    const saved = afterPublish({ outcome: 'published', commit: 'abc' }, 1)
    expect(saved).toEqual({ kind: 'saved', commit: 'abc', since: 1 })
    expect(isWaiting(saved)).toBe(true)
    expect(isWaiting({ kind: 'going-live', commit: 'abc', since: 1 })).toBe(true)
    expect(afterPublish({ outcome: 'unchanged', commit: 'abc' }, 1).kind).toBe('saved')
    expect(afterPublish({ outcome: 'invalid', errors: [] }, 1).kind).toBe('invalid')
    expect(isWaiting({ kind: 'failed', commit: 'abc', since: 1 })).toBe(false)
  })

  it('counts the time since Publish was pressed and says when it runs well past the usual time', () => {
    const start = Date.parse('2026-12-30T10:00:00Z')
    expect(publishClock(start, start + 252_000, 360)).toEqual({
      shown: '4:12',
      minutes: 6,
      slow: false,
    })
    expect(publishClock(start, start + 600_000).slow).toBe(true)
    expect(publishClock(start, start + 600_000).minutes).toBe(5)
  })

  it('waits for uploads and for every required field before publishing', () => {
    const edited = updateProject(start(), 'bodu-east-lane', (item) =>
      setText(item, 'title', 'en', 'Bodu'),
    )
    expect(canPublish(start(), 0, [])).toBe(false)
    expect(canPublish(edited, 0, problems(edited))).toBe(true)
    expect(canPublish(edited, 1, problems(edited))).toBe(false)

    const blankName = updateProject(edited, 'bodu-east-lane', (item) =>
      setText(item, 'title', 'cn', ''),
    )
    expect(canPublish(blankName, 0, problems(blankName))).toBe(false)
    const found = fieldProblems(problems(blankName), 'projects/bodu-east-lane.json')
    expect(problemFor(found, 'title.cn')).toEqual({ en: 'Required', cn: '必填' })
  })
})
