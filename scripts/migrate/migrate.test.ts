import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { describe, expect, it } from 'vitest'
import type { Awards, News, Project } from '../../shared/schema/content.ts'
import { referencedImages } from '../../shared/schema/photos.ts'
import { uploadPhotos } from './bucket.ts'
import type { UploadStore } from './upload-store.ts'
import { fitted, merge, photoId, sourceUrls } from './merge.ts'
import { isDownloaded, sameShot, shot, shows, type Shot } from './photos.ts'
import {
  matches as matchesSchema,
  pages,
  readJson,
  translations,
  type Prototype,
} from './schema.ts'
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

  it('T007-19 gives a story with no photo of its own the cover the Chinese news list shows, unless the match table picks another', () => {
    const downloaded = sources.photos.filter(isDownloaded)
    const listed = downloaded.find(({ url }) => url.endsWith('20260918111908_90477.jpg'))
    const picked = downloaded.at(0)
    if (!listed || !picked) throw new Error('The fixture lacks the photos')
    const cover = (merged: typeof files, slug: string) =>
      (JSON.parse(merged[`news/${slug}.json`] ?? '{}') as News).cover?.id
    expect(cover(files, 'bodu-new-vision-part-1')).toBe(photoId(listed))
    const chosen = merge(
      sources,
      {
        ...matches,
        news: matches.news.map((match) =>
          match.slug === 'bodu-new-vision-part-1'
            ? { ...match, photo: { url: picked.url, reason: 'test' } }
            : match,
        ),
      },
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
    )
    expect(cover(chosen.files, 'bodu-new-vision-part-1')).toBe(photoId(picked))
  })

  it("T007-20 takes a larger copy of a story's photo from a project, but never another story's own cover or over a photo the match table picked", async () => {
    const listed = sources.photos
      .filter(isDownloaded)
      .find(({ url }) => url.endsWith('20260918111908_90477.jpg'))
    const project = (sourceUrls(sources, matches).get(matches.projects[0].slug) ?? [])
      .flatMap(
        (url) => sources.photos.filter(isDownloaded).find((photo) => photo.url === url) ?? [],
      )
      .at(2)
    if (!listed || !project) throw new Error('The fixture lacks the photos')
    const picture = readFileSync(join(FIXTURE, 'photos', 'courtyard.jpg'))
    const small = await shot(await sharp(picture).resize(300).toBuffer())
    const large = await shot(picture)
    const cover = (merged: typeof files, slug: string) =>
      (JSON.parse(merged[`news/${slug}.json`] ?? '{}') as News).cover?.id
    const rerun = (from: typeof sources, table: typeof matches, shots: Map<string, Shot>) =>
      merge(
        from,
        table,
        readJson(join(FIXTURE, 'pages.json'), pages),
        readJson('scripts/migrate/translations.json', translations),
        shots,
      ).files

    const fromProject = rerun(
      sources,
      matches,
      new Map([
        [listed.sha256, small],
        [project.sha256, large],
      ]),
    )
    expect(cover(fromProject, 'bodu-new-vision-part-1')).toBe(photoId(project))
    const picked = rerun(
      sources,
      {
        ...matches,
        news: matches.news.map((match) =>
          match.cn === 90 ? { ...match, photo: { url: listed.url, reason: 'test' } } : match,
        ),
      },
      new Map([
        [listed.sha256, small],
        [project.sha256, large],
      ]),
    )
    expect(cover(picked, 'bodu-new-vision-part-1')).toBe(photoId(listed))

    const other = {
      ...listed,
      url: 'http://www.atl-design.com/uploadpic/other.jpg',
      width: 1920,
      height: 1194,
      sha256: 'f'.repeat(64),
    }
    const story = sources.cn.news.find(({ id }) => id === 90)
    if (!story) throw new Error('The fixture lacks story 90')
    const twoStories = rerun(
      {
        ...sources,
        photos: [...sources.photos, other],
        cn: { ...sources.cn, news: [...sources.cn.news, { ...story, id: 91, cover: other.url }] },
      },
      { ...matches, news: [...matches.news, { slug: 'other-story', cn: 91 }] },
      new Map([
        [listed.sha256, small],
        [other.sha256, large],
      ]),
    )
    expect(cover(twoStories, 'bodu-new-vision-part-1')).toBe(photoId(listed))
    expect(cover(twoStories, 'other-story')).toBe(photoId(other))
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

  it('T007-11 finds the same shot without its bars, cropped or shrunk, and not a nearby view, a relit one or a strip of it, and counts a dark sky as picture', async () => {
    const photo = (name: string) => readFileSync(join(FIXTURE, 'photos', `${name}.jpg`))
    const hall = await shot(photo('hall-warm'))
    const { width, height } = await sharp(photo('hall-warm')).metadata()
    const unbarred = await sharp(photo('hall-warm'))
      .extract({ left: 128, top: 0, width: width - 256, height })
      .toBuffer()
    const courtyard = photo('courtyard')
    const base = await shot(courtyard)
    const cropped = await sharp(courtyard)
      .extract({ left: 40, top: 30, width: 680, height: 450 })
      .toBuffer()
    const variant = (image: Sharp) => image.jpeg().toBuffer().then(shot)

    expect([hall.bars, (await shot(unbarred)).bars]).toEqual([true, false])
    expect(sameShot(hall, await shot(unbarred))).toBe(true)
    expect(sameShot(base, await shot(cropped))).toBe(true)
    expect(sameShot(base, await variant(sharp(courtyard).resize(300)))).toBe(true)
    expect(sameShot(base, await shot(photo('courtyard-nearby')))).toBe(false)
    expect(sameShot(hall, await shot(photo('hall-cool')))).toBe(false)
    expect(sameShot(base, await variant(sharp(courtyard).linear([1.25, 1, 0.7], [0, 0, 0])))).toBe(
      false,
    )
    expect(sameShot(base, await variant(sharp(courtyard).linear(0.4, 0)))).toBe(false)
    const sky = sharp(courtyard).extend({ top: 100, background: { r: 25, g: 25, b: 25 } })
    const [night, lighter] = await Promise.all([
      variant(sky.clone()),
      variant(sky.clone().linear(1.8, 0)),
    ])
    expect([night.bars, shows(night, lighter)]).toEqual([false, 1])
    const strip = sharp(courtyard).extract({ left: 0, top: 210, width: 800, height: 80 })
    expect(sameShot(base, await variant(strip))).toBe(false)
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

  it('T007-14 keeps a copy without black bars, or one that shows more, over a larger copy unless it is much smaller, never a relit copy, always a crop the prototype chose, and never a wider framing of a photo it chose', async () => {
    const { slug } = matches.projects[0]
    const urls = sourceUrls(sources, matches).get(slug) ?? []
    const byUrl = new Map(sources.photos.filter(isDownloaded).map((photo) => [photo.url, photo]))
    const [first, , third] = urls.flatMap((url) => byUrl.get(url) ?? [])
    const photo = (name: string) => readFileSync(join(FIXTURE, 'photos', `${name}.jpg`))
    const hall = photo('hall-warm')
    const { width, height } = await sharp(hall).metadata()
    const courtyard = sharp(photo('courtyard'))
    const keeper = async (
      small: Buffer,
      large: Buffer,
      pool = sources,
      exact: string[] = [],
      framed: string[] = [],
    ) => {
      const result = merge(
        pool,
        matches,
        readJson(join(FIXTURE, 'pages.json'), pages),
        readJson('scripts/migrate/translations.json', translations),
        new Map([
          [first.sha256, await shot(small)],
          [third.sha256, await shot(large)],
        ]),
        {
          projects: framed.length
            ? [
                {
                  slug,
                  title: { en: 'S', cn: 'S' },
                  location: { en: 'X', cn: 'X' },
                  category: 'arts-and-culture',
                  description: { en: [], cn: [] },
                  photos: framed,
                },
              ]
            : [],
          awards: [],
          bodies: {},
          news: [],
          exact,
        },
      )
      const ids = (JSON.parse(result.files[`projects/${slug}.json`] ?? '{}') as Project).images.map(
        ({ id }) => id,
      )
      return [photoId(first), photoId(third)].filter((id) => ids.includes(id))
    }

    const bare = await sharp(hall)
      .extract({ left: 128, top: 0, width: width - 256, height })
      .resize({ width: 1200 })
      .toBuffer()
    expect(await keeper(bare, await sharp(hall).resize({ width: 1920 }).toBuffer())).toEqual([
      photoId(first),
    ])
    const narrow = await courtyard
      .clone()
      .extract({ left: 0, top: 75, width: 800, height: 450 })
      .resize({ width: 2560 })
      .toBuffer()
    const wide = (size: number) => courtyard.clone().resize({ width: size }).toBuffer()
    expect([await keeper(await wide(1600), narrow), await keeper(await wide(900), narrow)]).toEqual(
      [[photoId(first)], [photoId(third)]],
    )
    expect(await keeper(await wide(900), narrow, sources, [first.url])).toContain(photoId(first))
    const tight = await courtyard
      .clone()
      .extract({ left: 0, top: 75, width: 800, height: 450 })
      .resize({ width: 1600 })
      .toBuffer()
    expect([
      await keeper(tight, await wide(2560)),
      await keeper(tight, await wide(2560), sources, [], [first.url]),
    ]).toEqual([[photoId(third)], [photoId(first)]])

    const lookalike = {
      ...sources,
      photos: sources.photos.map((each) =>
        each === third
          ? { ...third, detail: first.detail, width: first.width * 2, height: first.height * 2 }
          : each,
      ),
    }
    const cool = await sharp(photo('hall-cool')).resize({ width: 2400 }).toBuffer()
    expect(
      await keeper(await sharp(hall).resize({ width: 1200 }).toBuffer(), cool, lookalike),
    ).toEqual([photoId(first), photoId(third)])
  })

  it('T007-17 looks among unlinked photos for a bar-free copy of a large barred or banner-shaped photo', async () => {
    const { slug } = matches.projects[0]
    const byUrl = new Map(sources.photos.filter(isDownloaded).map((photo) => [photo.url, photo]))
    const [first] = (sourceUrls(sources, matches).get(slug) ?? []).flatMap(
      (url) => byUrl.get(url) ?? [],
    )
    const spare = sources.photos.filter(isDownloaded).find(({ source }) => source === 'wordpress')
    const hall = readFileSync(join(FIXTURE, 'photos', 'hall-warm.jpg'))
    const { width, height } = await sharp(hall).metadata()
    const bare = await sharp(hall)
      .extract({ left: 128, top: 0, width: width - 256, height })
      .resize({ width: 1800 })
      .toBuffer()
    const result = merge(
      sources,
      matches,
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
      new Map([
        [first.sha256, await shot(await sharp(hall).resize({ width: 2400 }).toBuffer())],
        [spare?.sha256 ?? '', await shot(bare)],
      ]),
    )
    expect((JSON.parse(result.files[`projects/${slug}.json`] ?? '{}') as Project).cover.id).toBe(
      spare && photoId(spare),
    )
    const courtyard = sharp(readFileSync(join(FIXTURE, 'photos', 'courtyard.jpg')))
    const [wide, project] = matches.projects.flatMap(({ slug: owner }) =>
      (sourceUrls(sources, matches).get(owner) ?? [])
        .flatMap((url) => byUrl.get(url) ?? [])
        .filter((photo) => photo.width > photo.height * 2)
        .map((photo) => [photo, owner] as const),
    )[0] ?? [first, slug]
    const banner = await courtyard
      .clone()
      .extract({ left: 0, top: 110, width: 800, height: 380 })
      .resize({ width: 1920 })
      .toBuffer()
    const widened = merge(
      sources,
      matches,
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
      new Map([
        [wide.sha256, await shot(banner)],
        [
          spare?.sha256 ?? '',
          await shot(
            await courtyard
              .clone()
              .extract({ left: 0, top: 50, width: 800, height: 500 })
              .resize({ width: 2000 })
              .toBuffer(),
          ),
        ],
      ]),
    )
    const ids = (
      JSON.parse(widened.files[`projects/${project}.json`] ?? '{}') as Project
    ).images.map(({ id }) => id)
    expect([ids.includes(photoId(wide)), spare && ids.includes(photoId(spare))]).toEqual([
      false,
      true,
    ])
  })

  it("T007-15 keeps two matching photos from one source at one size, and leaves out dropped ones, any copy of them, and barred photos beyond the prototype's", async () => {
    const project = matches.projects.find(({ slug }) => slug === 'silk-road-street')
    const byUrl = new Map(sources.photos.filter(isDownloaded).map((photo) => [photo.url, photo]))
    const twins = (sourceUrls(sources, matches).get('silk-road-street') ?? [])
      .flatMap((url) => byUrl.get(url) ?? [])
      .filter(({ source, width }) => source === 'v1' && width === 4592)
      .slice(0, 2)
    const same = await shot(readFileSync(join(FIXTURE, 'photos', 'courtyard.jpg')))
    const migrate = (table: typeof matches) =>
      merge(
        sources,
        table,
        readJson(join(FIXTURE, 'pages.json'), pages),
        readJson('scripts/migrate/translations.json', translations),
        new Map(twins.map(({ sha256 }) => [sha256, same])),
      ).files
    const ids = twins.map(photoId)
    const both = migrate(matches)
    expect(ids).toHaveLength(2)
    expect(ids.every((id) => both['projects/silk-road-street.json'].includes(id))).toBe(true)

    const [kept, dropped] = twins
    const without = migrate({
      ...matches,
      projects: matches.projects.map((match) =>
        match === project ? { ...match, drop: [{ url: dropped.url, reason: 'test' }] } : match,
      ),
    })
    expect(Object.values(without).some((text) => text.includes(photoId(dropped)))).toBe(false)

    const spare = sources.photos.filter(isDownloaded).find(({ width }) => width !== dropped.width)
    const prize = { ...matches.awards[0], id: 'silk-prize', projects: ['silk-road-street'] }
    const listed = merge(
      sources,
      {
        ...matches,
        awards: [...matches.awards, prize],
        projects: matches.projects.map((match) =>
          match === project ? { ...match, drop: [{ url: dropped.url, reason: 'test' }] } : match,
        ),
      },
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
      new Map([
        [dropped.sha256, same],
        [kept.sha256, await shot(readFileSync(join(FIXTURE, 'photos', 'hall-warm.jpg')))],
        [
          spare?.sha256 ?? '',
          await shot(
            await sharp(readFileSync(join(FIXTURE, 'photos', 'courtyard.jpg')))
              .resize(600)
              .toBuffer(),
          ),
        ],
      ]),
      {
        projects: [
          {
            slug: 'silk-road-street',
            title: { en: 'S', cn: 'S' },
            location: { en: 'X', cn: 'X' },
            category: 'arts-and-culture',
            description: { en: [], cn: [] },
            photos: [spare?.url ?? ''],
          },
        ],
        awards: [
          {
            project: 'silk-road-street',
            year: prize.year,
            body: prize.body,
            name: prize.name,
            picture: dropped.url,
          },
        ],
        bodies: {},
        news: [],
        exact: [],
      },
    ).files
    const gallery = listed['projects/silk-road-street.json']
    expect([
      spare && gallery.includes(photoId(spare)),
      gallery.includes(photoId(kept)),
      (JSON.parse(listed['awards.json'] ?? '{}') as Awards).awards.find(({ id }) => id === prize.id)
        ?.image?.id === photoId(dropped),
    ]).toEqual([false, false, false])
  })

  it('T007-16 opens a gallery on its chosen first photo, gives an award its chosen photo, and refuses a chosen photo, snapshot photo, body or slug that does not exist', () => {
    const [project] = matches.projects
    const [award] = matches.awards
    const urls = sourceUrls(sources, matches).get(project.slug) ?? []
    const byUrl = new Map(sources.photos.filter(isDownloaded).map((photo) => [photo.url, photo]))
    const last = urls.findLast((url) => byUrl.has(url)) ?? ''
    const chosen = { url: last, reason: 'test' }
    const files = merge(
      sources,
      {
        ...matches,
        projects: [{ ...project, first: chosen }, ...matches.projects.slice(1)],
        awards: [{ ...award, photo: chosen }, ...matches.awards.slice(1)],
      },
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
    ).files
    const gallery = JSON.parse(files[`projects/${project.slug}.json`] ?? '{}') as Project
    const shown = (JSON.parse(files['awards.json'] ?? '{}') as Awards).awards.find(
      ({ id }) => id === award.id,
    )
    expect([gallery.images[0]?.id, gallery.cover.id, shown?.image?.id]).toEqual(
      Array(3).fill(gallery.images[0]?.id),
    )
    expect(gallery.images[0]?.id).not.toBe(records<Project>('projects')[0]?.images[0]?.id)
    expect(() =>
      merge(
        sources,
        { ...matches, projects: [{ ...project, first: { url: 'mistyped', reason: 'test' } }] },
        readJson(join(FIXTURE, 'pages.json'), pages),
        readJson('scripts/migrate/translations.json', translations),
      ),
    ).toThrow('mistyped')
    expect(() =>
      merge(
        sources,
        { ...matches, trimmed: ['drive:_trimmed/gone-trimmed.jpg'] },
        readJson(join(FIXTURE, 'pages.json'), pages),
        readJson('scripts/migrate/translations.json', translations),
      ),
    ).toThrow('gone-trimmed')
    const snapshot = (changes: Partial<Prototype>) => () =>
      merge(
        sources,
        matches,
        readJson(join(FIXTURE, 'pages.json'), pages),
        readJson('scripts/migrate/translations.json', translations),
        new Map(),
        { projects: [], awards: [], bodies: {}, news: [], exact: [], ...changes },
      )
    expect(snapshot({ exact: ['no-such-photo'] })).toThrow('no-such-photo')
    expect(snapshot({ bodies: { 'no-such-body': 'X' } })).toThrow('no-such-body')
    expect(
      snapshot({
        awards: [{ ...matches.awards[0], project: 'no-such-project' }],
      }),
    ).toThrow('no-such-project')
    expect(
      snapshot({
        news: [
          {
            slug: 'no-such-story',
            date: '2001-01-01',
            photos: [],
            title: { en: 'X' },
            paragraphs: { en: [] },
          },
        ],
      }),
    ).toThrow('no-such-story')
  })

  it('T007-18 takes titles, places, addresses, years, text, photo order, project order, award names and pictures, and news from the approved prototype, keeping extra photos and marking translations', () => {
    const [first, second, english] = matches.projects
    const [award] = matches.awards
    const urls = sourceUrls(sources, matches).get(first.slug) ?? []
    const byUrl = new Map(sources.photos.filter(isDownloaded).map((photo) => [photo.url, photo]))
    const last = urls.findLast((url) => byUrl.has(url)) ?? ''
    const photo = byUrl.get(last)
    const [story, drafted] = matches.news
    const site =
      sources.cn.news
        .find(({ id }) => id === story.cn)
        ?.body.flatMap((block) => (block.type === 'paragraph' ? [block.text] : [])) ?? []
    const told = (lines: string[]) => ({
      slug: story.slug,
      date: '2001-02-03',
      photos: [last],
      title: { en: 'Story', cn: '故事' },
      paragraphs: { en: site.map(() => 'Told.'), cn: lines },
    })
    const twin = { ...award, id: `${award.id}-twin`, name: { en: 'Other', cn: '其他' } }
    const shown = {
      slug: first.slug,
      title: { en: 'Approved', cn: '定稿' },
      location: { en: 'Wuxi, China', cn: '无锡' },
      address: { en: 'Lake Road', cn: '湖路' },
      year: 2001,
      category: 'hospitality',
      description: { en: ['One.', 'Two.'], cn: ['一。', '二。'] },
      photos: [last],
      translated: ['description.en' as const],
    }
    const result = merge(
      sources,
      {
        ...matches,
        projects: matches.projects.map((project) => ({ ...project, year: 2001 })),
        awards: [...matches.awards, twin],
      },
      readJson(join(FIXTURE, 'pages.json'), pages),
      readJson('scripts/migrate/translations.json', translations),
      new Map(),
      {
        projects: [
          { ...shown, slug: second.slug, photos: [] },
          shown,
          { ...shown, slug: english.slug, photos: [], translated: [] },
        ],
        awards: [
          {
            project: award.projects[0] ?? null,
            year: award.year,
            body: award.body,
            name: { en: 'Prize', cn: award.name.cn },
            picture: last,
          },
        ],
        bodies: { [award.body]: 'Short' },
        news: [story, drafted].map(({ slug }) => ({
          slug,
          date: '2001-02-03',
          photos: [last],
          title: { en: 'Story', cn: '故事' },
          paragraphs:
            slug === story.slug
              ? { en: site.map(() => 'Told.'), cn: site.map((line) => `${line}。`) }
              : { en: ['Told.'], cn: ['讲述。'] },
        })),
        exact: [],
      },
    ).files
    const project = JSON.parse(result[`projects/${first.slug}.json`] ?? '{}') as Project
    const prizes = JSON.parse(result['awards.json'] ?? '{}') as Awards
    const flagged = (slug: string) =>
      (JSON.parse(result[`projects/${slug}.json`] ?? '{}') as Project).machineTranslated.filter(
        (path) => /^(title|description|address)\./.test(path),
      )
    expect([flagged(first.slug), flagged(english.slug)]).toEqual([
      ['address.cn', 'description.en'],
      ['title.cn', 'address.cn', 'description.cn'],
    ])
    expect(project.images.length).toBe(
      new Set(urls.flatMap((url) => byUrl.get(url)?.sha256 ?? [])).size,
    )
    expect(project).toMatchObject({
      cover: { id: photo && photoId(photo) },
      title: shown.title,
      location: shown.location,
      address: shown.address,
      year: 2001,
      category: 'hospitality',
      description: { en: 'One.\n\nTwo.', cn: '一。\n\n二。' },
    })
    expect(
      (JSON.parse(result['order.json'] ?? '{}') as Partial<Record<string, string[]>>)[
        '2001'
      ]?.slice(0, 2),
    ).toEqual([second.slug, first.slug])
    const prize = (id: string) => prizes.awards.find((each) => each.id === id)
    expect([
      prize(award.id)?.name.en,
      prize(award.id)?.image?.id,
      prize(twin.id)?.name.en,
      prizes.bodies.find(({ id }) => id === award.body)?.name.en,
    ]).toEqual(['Prize', photo && photoId(photo), 'Other', 'Short'])

    const storyIn = (files: Record<string, string>, slug: string) =>
      JSON.parse(files[`news/${slug}.json`] ?? '{}') as News
    const [original, draft] = [storyIn(result, story.slug), storyIn(result, drafted.slug)]
    expect([
      original.date,
      original.title.en,
      original.body[0],
      original.cover?.id,
      original.body.filter(({ type }) => type === 'image').length,
    ]).toEqual([
      '2001-02-03',
      'Story',
      { type: 'paragraph', text: { en: 'Told.', cn: `${site[0] ?? ''}。` } },
      photo && photoId(photo),
      1,
    ])
    const unlike = storyIn(
      merge(
        sources,
        matches,
        readJson(join(FIXTURE, 'pages.json'), pages),
        readJson('scripts/migrate/translations.json', translations),
        new Map(),
        {
          projects: [],
          awards: [],
          bodies: {},
          news: [told(site.map((line) => line.slice(0, Math.ceil(line.length / 2))))],
          exact: [],
        },
      ).files,
      story.slug,
    )
    const half = site[0]?.slice(0, Math.ceil(site[0].length / 2))
    expect([unlike.body[0], unlike.machineTranslated.includes('body.0.text.cn')]).toEqual([
      { type: 'paragraph', text: { en: 'Told.', cn: half } },
      true,
    ])
    expect([
      original.machineTranslated.filter((path) => path.endsWith('.cn')),
      draft.body[0],
      draft.machineTranslated,
    ]).toEqual([
      ['title.cn'],
      { type: 'paragraph', text: { en: 'Told.', cn: '讲述。' } },
      ['title.en', 'body.0.text.en'],
    ])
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
