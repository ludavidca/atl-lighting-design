import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import type { News, Project } from '../../shared/schema/content.ts'
import { referencedImages } from '../../shared/schema/photos.ts'
import { uploadPhotos } from './bucket.ts'
import type { UploadStore } from './upload-store.ts'
import { fitted, merge, photoId, sourceUrls } from './merge.ts'
import { isDownloaded } from './photos.ts'
import { matches as matchesSchema, pages, readJson, translations } from './schema.ts'
import { readSources } from './sources.ts'
import { unaccounted, unredirected } from './audit.ts'

const FIXTURE = 'tests/fixtures/migrate'
const sources = readSources(join(FIXTURE, 'source'))
const matches = readJson(join(FIXTURE, 'matches.json'), matchesSchema)
const run = () =>
  merge(
    sources,
    matches,
    readJson(join(FIXTURE, 'pages.json'), pages),
    readJson('scripts/migrate/translations.json', translations),
  )
const merged = run()
const files = merged.files
const records = <T>(folder: string) =>
  Object.entries(files)
    .filter(([file]) => file.startsWith(`${folder}/`))
    .map(([, text]) => JSON.parse(text) as T)

describe('migration', () => {
  it('T007-1 reads the saved copy of each source', () => {
    const { v1, cn } = sources
    expect([v1.projects.length, v1.news.length, v1.awards.length]).toEqual([6, 1, 3])
    expect([cn.projects.length, cn.news.length, cn.honors.length]).toEqual([5, 2, 6])
    expect(
      cn.projects.every((p) => p.title && p.paragraphs.length > 0 && p.images.length > 0),
    ).toBe(true)
  })

  it('T007-2 gives the same files every run', () => {
    expect(merged.wanted).toEqual([])
    expect(run().files).toEqual(merged.files)
  })

  it('T007-3 migrates or lists with a reason every item of every source', () => {
    expect(unaccounted(sources, matches)).toEqual([])
    const withoutPalace = { ...matches, projects: matches.projects.slice(1) }
    expect(unaccounted(sources, withoutPalace)).toEqual(['v1:confucian-palace', 'cn-case:27'])
  })

  it('T007-4 has no duplicate slugs or photos, none from a left-out project, and every photo is a downloaded original at its size', () => {
    const projects = records<Project>('projects')
    const news = records<News>('news')
    const slugs = [...projects, ...news].map(({ slug }) => slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const project of projects) {
      const ids = project.images.map(({ id }) => id)
      expect(new Set(ids).size).toBe(ids.length)
    }
    const originals = new Map(
      sources.photos.filter(isDownloaded).map((p) => [photoId(p), fitted(p)]),
    )
    const leftOut = matches.excluded.flatMap(({ ref }) => (ref.startsWith('drive:') ? [ref] : []))
    expect(
      merged.photos.filter((photo) => leftOut.some((ref) => photo.url.startsWith(`${ref}/`))),
    ).toEqual([])
    const used = referencedImages(files).map(({ image }) => image)
    expect(used.length).toBeGreaterThan(0)
    for (const image of used)
      expect(originals.get(image.id)).toEqual({ width: image.width, height: image.height })
  })

  it('T007-8 shares a photo between projects only when both old pages used the same file', () => {
    const urls = sourceUrls(sources, matches)
    const bytes = new Map(sources.photos.map((photo) => [photo.url, photo.sha256 ?? '']))
    const users = new Map<string, string[]>()
    for (const project of records<Project>('projects'))
      for (const { id } of project.images) users.set(id, [...(users.get(id) ?? []), project.slug])
    const unpaired = [...users].filter(
      ([id, slugs]) =>
        slugs.length > 1 &&
        !slugs.every((slug) =>
          (urls.get(slug) ?? []).some((url) => bytes.get(url)?.startsWith(id)),
        ),
    )
    expect(unpaired).toEqual([])
  })

  it('T007-9 redirects every page link found on the saved Chinese site', () => {
    const known = sources.cn.links.filter((link) => /id=27$|about\.php$/.test(link))
    expect(known).toHaveLength(2)
    expect(unredirected(known, merged.redirects)).toEqual([])
    const unknown = `${sources.sites.cn}unknown.php`
    expect(unredirected([unknown], merged.redirects)).toEqual([unknown])
  })

  it('T007-5 leaves no Google address in content', () => {
    const google =
      /google(apis|usercontent)?\.com|gstatic\.com|firebase(storage)?\.|appspot\.com|goo\.gl/i
    expect(Object.keys(files).filter((file) => google.test(files[file] ?? ''))).toEqual([])
  })

  it('T007-10 gives each news paragraph and sub-heading its own block, in both languages, with entities decoded', () => {
    const body = records<News>('news').flatMap((story) => story.body)
    const text = body.flatMap((block) =>
      block.type === 'paragraph' ? [block.text.en, block.text.cn] : [],
    )
    expect(text.filter((line) => line.includes('\n') || /&[a-z]+;/i.test(line))).toEqual([])
    const bodu = records<News>('news').find((story) => story.slug === 'bodu-new-vision-part-1')
    expect(bodu?.body[0]).toEqual({
      type: 'paragraph',
      text: { en: "Zhengzhou's labels", cn: '关于郑州的标签' },
    })
  })

  it('T007-6 records both sources for an item found on both sites', () => {
    const projects = records<Project>('projects')
    for (const match of matches.projects.filter((m) => m.v1 && (m.cn || m.cnShared))) {
      expect(projects.find((p) => p.slug === match.slug)?.source).toEqual(
        expect.arrayContaining(['en-site', 'cn-site']),
      )
    }
    const news = records<News>('news')
    for (const match of matches.news.filter((m) => m.v1 && m.cn)) {
      expect(news.find((n) => n.slug === match.slug)?.source).toEqual(
        expect.arrayContaining(['en-site', 'cn-site']),
      )
    }
  })

  it('T007-7 uploads only valid photo files, only after --apply, without replacing what is there', async () => {
    const jpeg = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } })
      .jpeg()
      .toBuffer()
    const folder = (files: Record<string, Buffer | string>) => {
      const root = mkdtempSync(join(tmpdir(), 'upload-'))
      for (const [path, data] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true })
        writeFileSync(join(root, path), data)
      }
      return root
    }
    const md5 = (data: string) => createHash('md5').update(data).digest('base64')
    const writes: [string, string, string][] = []
    const store: UploadStore = {
      bucket: 'test',
      account: () => Promise.resolve('test'),
      list: (prefix) =>
        Promise.resolve(
          prefix === 'derived/'
            ? [{ name: 'derived/a/meta.json', generation: '5', md5: md5('{}') }]
            : [{ name: 'originals/a', generation: '7', md5: 'other' }],
        ),
      write: (path, _data, type, generation) => {
        writes.push([path, type, generation])
        return Promise.resolve(path.endsWith('960.webp') ? 'kept' : 'written')
      },
    }
    const root = folder({
      'originals/a': jpeg,
      'derived/a/480.webp': 'w',
      'derived/a/960.webp': 'w',
      'derived/a/meta.json': '{}',
    })

    const dry = await uploadPhotos(store, `${root}/`, { apply: false, overwrite: false })
    expect([dry.add, dry.changed, dry.same]).toEqual([
      ['derived/a/480.webp', 'derived/a/960.webp'],
      ['originals/a'],
      ['derived/a/meta.json'],
    ])
    expect(writes).toEqual([])

    const applied = await uploadPhotos(store, root, { apply: true, overwrite: false })
    expect(writes).toEqual([
      ['derived/a/480.webp', 'image/webp', '0'],
      ['derived/a/960.webp', 'image/webp', '0'],
    ])
    expect(applied.kept).toEqual(['derived/a/960.webp'])

    writes.length = 0
    await uploadPhotos(store, root, { apply: true, overwrite: true })
    expect(writes.at(-1)).toEqual(['originals/a', 'image/jpeg', '7'])

    writes.length = 0
    const stray = folder({ 'originals/b': jpeg, 'evil/x.json': '{}' })
    await expect(uploadPhotos(store, stray, { apply: true, overwrite: true })).rejects.toThrow(
      'evil/x.json',
    )
    const notPhoto = folder({ 'originals/c': 'text' })
    await expect(uploadPhotos(store, notPhoto, { apply: true, overwrite: true })).rejects.toThrow(
      'originals/c',
    )
    expect(writes).toEqual([])
  })
})
