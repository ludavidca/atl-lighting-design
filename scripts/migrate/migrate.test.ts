import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import type { Awards, News, Project } from '../../shared/schema/content.ts'
import { referencedImages } from '../../shared/schema/photos.ts'
import { uploadPhotos } from './bucket.ts'
import type { UploadStore } from './upload-store.ts'
import { fitted, merge, photoId, sourceUrls } from './merge.ts'
import { isDownloaded, sameShot, shot } from './photos.ts'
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

  it('T007-11 finds the same shot letterboxed, cropped or shrunk, and not a different one or a relit one', async () => {
    const scene = (shapes: string, background = '#203050') =>
      sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="${background}"/>${shapes}</svg>`,
        ),
      )
        .jpeg()
        .toBuffer()
    const hall =
      '<circle cx="300" cy="300" r="180" fill="#f0c060"/><rect x="650" y="150" width="380" height="520" fill="#a04020"/><polygon points="100,780 600,500 1100,780" fill="#e8e8e8"/>'
    const original = await scene(hall)
    const letterboxed = await sharp({
      create: { width: 1920, height: 937, channels: 3, background: '#000' },
    })
      .composite([{ input: await sharp(original).resize({ height: 937 }).toBuffer() }])
      .jpeg()
      .toBuffer()
    const cropped = await sharp(original)
      .extract({ left: 60, top: 40, width: 1080, height: 600 })
      .resize(480)
      .jpeg()
      .toBuffer()
    const other = await scene(
      '<rect x="80" y="80" width="300" height="640" fill="#40a0e0"/><circle cx="850" cy="420" r="260" fill="#f8f8f8"/>',
    )
    const relit = await scene(hall.replace('#f0c060', '#202020').replace('#a04020', '#f0f0a0'))

    const base = await shot(original)
    const inner = await shot(letterboxed)
    expect(Math.abs(inner.width - 1405) <= 2 && Math.abs(inner.height - 937) <= 2).toBe(true)
    expect(sameShot(base, await shot(letterboxed))).toBe(true)
    expect(sameShot(base, await shot(cropped))).toBe(true)
    expect(sameShot(base, await shot(other))).toBe(false)
    expect(sameShot(base, await shot(relit))).toBe(false)
  })

  it('T007-12 keeps one copy of a repeated shot, the largest, where the first copy stood', async () => {
    const { slug } = matches.projects[0]
    const urls = sourceUrls(sources, matches).get(slug) ?? []
    const byUrl = new Map(sources.photos.filter(isDownloaded).map((photo) => [photo.url, photo]))
    const [small, , large] = urls.flatMap((url) => byUrl.get(url) ?? [])
    const picture = await sharp({
      create: { width: 900, height: 600, channels: 3, background: '#000' },
    })
      .composite([
        {
          input: Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#304060"/><circle cx="250" cy="250" r="150" fill="#f0c060"/><rect x="520" y="120" width="260" height="400" fill="#a04020"/></svg>',
          ),
        },
      ])
      .jpeg()
      .toBuffer()
    const shots = new Map([
      [small.sha256, await shot(await sharp(picture).resize(300).toBuffer())],
      [large.sha256, await shot(picture)],
    ])
    const before = records<Project>('projects')[0]?.images.map(({ id }) => id) ?? []
    const deduped = merge(
      sources,
      matches,
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
      shots,
    )
    const after = (
      JSON.parse(deduped.files[`projects/${slug}.json`] ?? '{}') as Project
    ).images.map(({ id }) => id)
    expect(before).toEqual(expect.arrayContaining([photoId(small), photoId(large)]))
    expect(after).toEqual(
      before
        .filter((id) => id !== photoId(large))
        .map((id) => (id === photoId(small) ? photoId(large) : id)),
    )
  })

  it('T007-13 shows a different photo for each award of a project, the newest keeping its own', () => {
    const [award] = matches.awards
    const again = { ...award, id: `${award.id}-again`, year: award.year - 1 }
    const result = merge(
      sources,
      { ...matches, awards: [...matches.awards, again] },
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
    )
    const shown = (JSON.parse(result.files['awards.json'] ?? '{}') as Awards).awards.filter(
      ({ projects }) => projects.includes(award.projects[0] ?? ''),
    )
    const original = (JSON.parse(files['awards.json'] ?? '{}') as Awards).awards.find(
      ({ id }) => id === award.id,
    )
    expect(shown.find(({ id }) => id === award.id)?.image).toEqual(original?.image)
    expect(new Set(shown.map(({ image }) => image?.id)).size).toBe(shown.length)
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
