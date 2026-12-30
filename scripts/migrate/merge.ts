import { createHash } from 'node:crypto'
import type { Awards, Image, News, Project, SOURCES, Text } from '../../shared/schema/content.ts'
import { MAX_PHOTO_PIXELS } from '../../shared/schema/photos.ts'
import type { CnProject, V1Project } from './parse.ts'
import {
  best,
  copiesOf,
  isDownloaded,
  relit,
  sameShot,
  shows,
  type Downloaded,
  type Shot,
} from './photos.ts'
import { redirects, type Redirect } from './redirects.ts'
import {
  PHOTO_SOURCES,
  type Matches,
  type Pages,
  type Prototype,
  type Translations,
} from './schema.ts'
import type { Sources } from './sources.ts'

type Source = (typeof SOURCES)[number]

interface Wanted {
  key: string
  from: 'en' | 'cn'
  text: string
}

export interface Item {
  kind: 'project' | 'news' | 'award'
  slug: string
  title: Text
  source: Source[]
  machineTranslated: string[]
  notes: string[]
}

export interface Merged {
  files: Record<string, string>
  photos: Downloaded[]
  items: Item[]
  wanted: Wanted[]
  lowResolution: { item: string; url: string; width: number }[]
  redirects: Redirect[]
  unmatched: string[]
}

const LOW_RESOLUTION = 1600
const CLOSE_IN_SIZE = 1.2
const BIG_ENOUGH = 0.6
const WIDER = 1.08
const BANNER = 2

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)

export const photoId = (photo: Downloaded) => photo.sha256.slice(0, 16)

export function fitted({ width, height }: { width: number; height: number }) {
  const pixels = width * height
  if (pixels <= MAX_PHOTO_PIXELS) return { width, height }
  const smaller = Math.floor(width * Math.sqrt(MAX_PHOTO_PIXELS / pixels))
  return { width: smaller, height: Math.round((height * smaller) / width) }
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

const CITY_PREFIX = /^(北京|上海|南京|苏州|无锡|郑州|西安|杭州)\s+/

const SAME_TEXT = 0.9
const SAME_FRAMING = 0.9

const pairsOf = (text: string) => {
  const letters = Array.from(
    new Intl.Segmenter().segment(text.replace(/[\s\p{P}]/gu, '')),
    ({ segment }) => segment,
  )
  return new Set(letters.slice(1).map((letter, index) => `${letters[index] ?? ''}${letter}`))
}

const likeness = (a: string, b: string) => {
  const [first, second] = [pairsOf(a), pairsOf(b)]
  const shared = [...first].filter((pair) => second.has(pair)).length
  return first.size + second.size ? (2 * shared) / (first.size + second.size) : 0
}

const paragraphsOf = (text: string | undefined) =>
  (text ?? '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)

export function sourceUrls(sources: Sources, matches: Matches): Map<string, string[]> {
  const v1 = new Map(sources.v1.projects.map((project) => [project.key, project.images]))
  const cn = new Map(sources.cn.projects.map((project) => [project.id, project.images]))
  const honors = new Map(sources.cn.honors.map((honor) => [honor.id, honor.images]))
  return new Map(
    matches.projects.map((match) => [
      match.slug,
      [
        ...(match.first ? [match.first.url] : []),
        ...((match.v1 && v1.get(match.v1)) || []),
        ...((match.cn && cn.get(match.cn)) || []),
        ...(match.honors ?? []).flatMap((id) => honors.get(id) ?? []),
        ...(match.drive ?? []).flatMap((folder) =>
          sources.photos
            .filter((photo) => photo.url.startsWith(`drive:${folder}/`))
            .map((photo) => photo.url),
        ),
      ].filter(
        (url, index, urls) =>
          urls.indexOf(url) === index && !match.drop?.some((dropped) => dropped.url === url),
      ),
    ]),
  )
}

export function merge(
  sources: Sources,
  matches: Matches,
  pages: Pages,
  translations: Translations,
  shots: ReadonlyMap<string, Shot> = new Map(),
  prototype: Prototype = { projects: [], awards: [], bodies: {}, news: [], exact: [] },
): Merged {
  const approved = new Map(prototype.projects.map((project) => [project.slug, project]))
  const stories = new Map(prototype.news.map((story) => [story.slug, story]))
  const exact = new Set(prototype.exact)
  const framed = new Set([
    ...prototype.projects.flatMap(({ photos }) => photos),
    ...prototype.awards.flatMap(({ picture }) => (picture ? [picture] : [])),
  ])
  const mistyped = [
    ...prototype.projects.filter(
      ({ slug }) => !matches.projects.some((match) => match.slug === slug),
    ),
    ...prototype.news.filter(({ slug }) => !matches.news.some((match) => match.slug === slug)),
  ].map(({ slug }) => slug)
  if (mistyped.length) throw new Error(`prototype.json names unknown slugs: ${mistyped.join(', ')}`)
  const wanted: Wanted[] = []
  const items: Item[] = []
  const lowResolution: Merged['lowResolution'] = []
  const used = new Map<string, Downloaded>()
  const downloaded = sources.photos.filter(isDownloaded)
  const byUrl = new Map(sources.photos.map((photo) => [photo.url, photo]))
  const chosen = [
    ...matches.projects.flatMap((match) => [
      ...(match.drop ?? []),
      ...(match.first ? [match.first] : []),
    ]),
    ...matches.awards.flatMap((match) => (match.photo ? [match.photo] : [])),
    ...matches.news.flatMap((match) => (match.photo ? [match.photo] : [])),
    ...matches.trimmed.map((url) => ({ url })),
  ]
  const unknown = chosen.filter(({ url }) => !byUrl.has(url)).map(({ url }) => url)
  if (unknown.length)
    throw new Error(`matches.json names photos no source has: ${unknown.join(', ')}`)
  const shownUrls = [
    ...prototype.projects.flatMap(({ photos }) => photos),
    ...prototype.news.flatMap(({ photos }) => photos),
    ...prototype.awards.flatMap(({ picture }) => (picture ? [picture] : [])),
    ...prototype.exact,
  ]
  const bodyIds = new Set(matches.bodies.map(({ id }) => id))
  const wrong = [
    ...shownUrls.filter((url) => !byUrl.has(url)),
    ...[...prototype.awards.map(({ body }) => body), ...Object.keys(prototype.bodies)].filter(
      (body) => !bodyIds.has(body),
    ),
  ]
  if (wrong.length)
    throw new Error(`prototype.json names unknown photos or bodies: ${wrong.join(', ')}`)

  const translate = (key: string, from: 'en' | 'cn', text: string): string | undefined => {
    const done = translations[key]
    if (done?.from === hash(text)) return done.text
    wanted.push({ key, from, text })
    return undefined
  }

  const projectUrls = sourceUrls(sources, matches)
  const projectPhotos = [...projectUrls.values()].flat()
  const owned = new Set([
    ...projectPhotos,
    ...sources.cn.news.flatMap(({ cover }) => (cover ? [cover] : [])),
  ])
  const leftOut = matches.excluded.flatMap(({ ref }) =>
    ref.startsWith('drive:') ? [`${ref}/`] : [],
  )
  const dropped = new Set(
    matches.projects.flatMap((match) => match.drop ?? []).map(({ url }) => url),
  )
  const library = downloaded.filter(
    (photo) =>
      !owned.has(photo.url) &&
      !dropped.has(photo.url) &&
      !leftOut.some((folder) => photo.url.startsWith(folder)),
  )
  const photosAt = (urls: string[]) =>
    urls.flatMap((url) => {
      const photo = byUrl.get(url)
      return photo && isDownloaded(photo) ? [photo] : []
    })

  const area = (photo: Downloaded) => {
    const shot = shots.get(photo.sha256)
    return shot ? shot.width * shot.height : photo.width * photo.height
  }
  const longSide = (photo: Downloaded) => {
    const shot = shots.get(photo.sha256)
    return shot ? Math.max(shot.width, shot.height) : Math.max(photo.width, photo.height)
  }
  const sharper = (other: Downloaded, kept: Downloaded, top: number) => {
    const [mine, theirs] = [shots.get(other.sha256), shots.get(kept.sha256)]
    const bigEnough = (photo: Downloaded) => longSide(photo) >= top * BIG_ENOUGH
    if (mine && theirs) {
      if (mine.bars !== theirs.bars) return theirs.bars ? bigEnough(other) : !bigEnough(kept)
      const view = shows(theirs, mine)
      if (view > WIDER) return bigEnough(other)
      if (view < 1 / WIDER) return !bigEnough(kept)
    }
    return (
      area(other) > area(kept) * CLOSE_IN_SIZE ||
      (area(other) * CLOSE_IN_SIZE >= area(kept) &&
        PHOTO_SOURCES.indexOf(other.source) < PHOTO_SOURCES.indexOf(kept.source))
    )
  }
  const mayBeCropped = (photo: Downloaded) =>
    shots.get(photo.sha256)?.bars === true || photo.width / photo.height > BANNER
  const publishers = new Map<string, Set<string>>()
  for (const photo of downloaded)
    (
      publishers.get(photo.sha256) ?? publishers.set(photo.sha256, new Set()).get(photo.sha256)
    )?.add(photo.source)
  const sideBySide = (a: Downloaded, b: Downloaded) =>
    a.width === b.width &&
    a.height === b.height &&
    [...(publishers.get(a.sha256) ?? [])].some((source) => publishers.get(b.sha256)?.has(source))
  const sameAs = (a: Downloaded, b: Downloaded) => {
    if (sideBySide(a, b)) return false
    const [first, second] = [shots.get(a.sha256), shots.get(b.sha256)]
    return first !== undefined && second !== undefined && sameShot(first, second)
  }

  const widens = (a: Downloaded, b: Downloaded) => {
    const [first, second] = [shots.get(a.sha256), shots.get(b.sha256)]
    return first !== undefined && second !== undefined && shows(first, second) < SAME_FRAMING
  }
  const lit = (a: Downloaded, b: Downloaded) => {
    const [first, second] = [shots.get(a.sha256), shots.get(b.sha256)]
    return first !== undefined && second !== undefined && relit(first, second)
  }
  const image = (url: string, item: string, pool: Downloaded[]): Image | undefined => {
    const photo = byUrl.get(url)
    if (!photo || !isDownloaded(photo)) return undefined
    const largest = (copy: Downloaded) =>
      best(copiesOf(copy, [...pool, ...library]).filter((other) => !lit(copy, other)))
    const first = largest(photo)
    let top = longSide(first)
    const upgrade = (start: Downloaded, others: Downloaded[]) =>
      others.reduce((kept, other) => {
        if (other.sha256 === kept.sha256 || !(sameAs(first, other) || sameAs(kept, other)))
          return kept
        if (lit(first, other)) return kept
        const candidate = largest(other)
        if (framed.has(url) && widens(candidate, photo)) return kept
        top = Math.max(top, longSide(candidate))
        return sharper(candidate, kept, top) ? candidate : kept
      }, start)
    if (exact.has(url)) {
      used.set(photoId(photo), photo)
      return { id: photoId(photo), ...fitted(photo) }
    }
    const fromPool = upgrade(first, pool)
    const winner =
      longSide(fromPool) < LOW_RESOLUTION || mayBeCropped(fromPool)
        ? upgrade(fromPool, library)
        : fromPool
    used.set(photoId(winner), winner)
    if (winner.width < LOW_RESOLUTION)
      lowResolution.push({ item, url: winner.url, width: winner.width })
    return { id: photoId(winner), ...fitted(winner) }
  }

  const images = (urls: string[], item: string, related: string[] = []) => {
    const pool = photosAt([...urls, ...related])
    const seen = new Set<string>()
    const chosen: Downloaded[] = []
    return urls.flatMap((url) => {
      const found = image(url, item, pool)
      if (!found || seen.has(found.id)) return []
      const photo = used.get(found.id)
      if (photo && chosen.some((each) => sameAs(each, photo))) return []
      if (photo && (framed.has(url) || exact.has(url))) chosen.push(photo)
      seen.add(found.id)
      return [found]
    })
  }

  const droppedFrom = (slugs: string[]) => {
    const unwanted = matches.projects
      .filter(({ slug }) => slugs.includes(slug))
      .flatMap(({ drop }) => drop ?? [])
      .flatMap(({ url }) => {
        const photo = byUrl.get(url)
        return photo && isDownloaded(photo) ? [photo] : []
      })
    return (photo: Downloaded) =>
      unwanted.some((gone) => gone.sha256 === photo.sha256 || sameAs(gone, photo))
  }

  const v1Projects = new Map(sources.v1.projects.map((project) => [project.key, project]))
  const cnProjects = new Map(sources.cn.projects.map((project) => [project.id, project]))
  const honors = new Map(sources.cn.honors.map((honor) => [honor.id, honor]))
  const cnNews = new Map(sources.cn.news.map((news) => [news.id, news]))
  const v1News = new Map(sources.v1.news.map((news) => [news.key, news]))
  const projects: Project[] = []

  for (const match of matches.projects) {
    const v1: V1Project | undefined = match.v1 ? v1Projects.get(match.v1) : undefined
    const cn: CnProject | undefined = match.cn ? cnProjects.get(match.cn) : undefined
    const shared = match.cnShared ? cnProjects.get(match.cnShared) : undefined
    const honorList = (match.honors ?? []).flatMap((id) => honors.get(id) ?? [])
    const key = `project:${match.slug}`
    const machine: string[] = []
    const notes: string[] = []

    const shown = approved.get(match.slug)
    const title: Text = shown?.title ?? {
      en: match.title.en ?? '',
      cn: match.title.cn ?? cn?.title.replace(CITY_PREFIX, '') ?? honorList.at(0)?.title ?? '',
    }
    if (!v1) machine.push('title.en')
    if (!cn && !honorList.length && !match.drive) machine.push('title.cn')

    const city = matches.places[match.place]
    const location: Text = shown?.location ?? {
      en: `${match.place}, China`,
      cn: `中国${city ?? ''}`,
    }
    machine.push(v1 ? 'location.cn' : 'location.en')
    if (shown?.address) machine.push(v1 ? 'address.cn' : 'address.en')
    if (shown)
      notes.push(
        'Title, location, year, category, description and photo order follow the approved prototype',
      )
    else if (match.placeNote) notes.push(`Location: ${match.placeNote}`)

    const en = v1?.description
    const zh = cn?.paragraphs.join('\n\n')
    let description: Text | undefined
    if (en && zh) description = { en, cn: zh }
    else if (en) {
      const text = translate(`${key}:description.cn`, 'en', en)
      if (text) description = { en, cn: text }
      if (text) machine.push('description.cn')
    } else if (zh) {
      const text = translate(`${key}:description.en`, 'cn', zh)
      if (text) description = { en: text, cn: zh }
      if (text) machine.push('description.en')
    }
    if (shown?.description.en.length) {
      description = {
        en: shown.description.en.join('\n\n'),
        cn: shown.description.cn.length
          ? shown.description.cn.join('\n\n')
          : (description?.cn ?? ''),
      }
      machine.splice(
        0,
        machine.length,
        ...machine.filter((path) => !path.startsWith('description.')),
      )
      if (!v1 || shown.translated?.includes('description.en')) machine.push('description.en')
      if (!cn && !match.drive) machine.push('description.cn')
    }
    if (!description) notes.push('No description')

    const year = shown?.year ?? v1?.year ?? match.year
    if (match.yearNote && !shown) notes.push(`Year: ${match.yearNote}`)
    if (year === undefined) notes.push('No year')
    if (match.match) notes.push(`Match: ${match.match}`)
    if (match.categoryNote && !shown) notes.push(`Category: ${match.categoryNote}`)

    const isUnwanted = droppedFrom([match.slug])
    const urls = [...(shown?.photos ?? []), ...(projectUrls.get(match.slug) ?? [])].filter(
      (url, index, all) => {
        const photo = byUrl.get(url)
        return all.indexOf(url) === index && !(photo && isDownloaded(photo) && isUnwanted(photo))
      },
    )
    const gallery = images(urls, match.slug).filter((picture, index) => {
      const photo = used.get(picture.id)
      if (!photo || isUnwanted(photo)) return !photo
      const extra = shown !== undefined && index >= shown.photos.length
      return !(extra && shots.get(photo.sha256)?.bars === true)
    })
    const source: Source[] = [
      ...(v1 ? (['en-site'] as const) : []),
      ...(cn || shared || honorList.length ? (['cn-site'] as const) : []),
      ...(gallery.some((photo) => used.get(photo.id)?.source === 'drive')
        ? (['drive'] as const)
        : []),
    ]
    const cover = gallery.at(0)
    if (!cover) throw new Error(`Project ${match.slug} has no photos`)
    const record: Project = {
      slug: match.slug,
      category: shown?.category ?? match.category,
      ...(year === undefined ? {} : { year }),
      title,
      location,
      ...(shown?.address ? { address: shown.address } : {}),
      ...(description ? { description } : {}),
      cover,
      images: gallery,
      hidden: false,
      machineTranslated: machine,
      source,
    }
    projects.push(record)
    items.push({
      kind: 'project',
      slug: match.slug,
      title,
      source,
      machineTranslated: record.machineTranslated,
      notes,
    })
  }

  const news: News[] = []
  for (const match of matches.news) {
    const v1 = match.v1 ? v1News.get(match.v1) : undefined
    const cn = match.cn ? cnNews.get(match.cn) : undefined
    const key = `news:${match.slug}`
    const machine: string[] = []
    const notes = match.note ? [match.note] : []
    const told = stories.get(match.slug)
    const en = told ? told.paragraphs.en.join('\n\n') : v1?.article
    const site = cn?.body
      .flatMap((block) => (block.type === 'paragraph' ? [block.text] : []))
      .join('\n\n')
    const drafted = told?.paragraphs.cn?.join('\n\n')
    const zh = drafted ?? site
    const original = (line: string, theirs: string[]) =>
      !v1 || theirs.some((own) => likeness(own, line) >= SAME_TEXT)
    const titleEn =
      told?.title.en ??
      match.title?.en ??
      (cn ? translate(`${key}:title.en`, 'cn', cn.title) : undefined)
    const shownTitle = told?.title.cn ?? cn?.title
    const titleCn =
      shownTitle ??
      (match.title?.en ? translate(`${key}:title.cn`, 'en', match.title.en) : undefined)
    if (!v1) machine.push('title.en')
    if (
      shownTitle === undefined ||
      (told?.title.cn !== undefined && !original(told.title.cn, cn ? [cn.title] : []))
    )
      machine.push('title.cn')
    const textEn = en ?? (zh ? translate(`${key}:body.0.text.en`, 'cn', zh) : undefined)
    const textCn = zh ?? (en ? translate(`${key}:body.0.text.cn`, 'en', en) : undefined)
    const linesEn = paragraphsOf(textEn)
    const linesCn = paragraphsOf(textCn)
    const paragraphs = Array.from(
      { length: Math.max(linesEn.length, linesCn.length) },
      (_, index) => {
        const pairEn = linesEn.at(index)
        const pairCn = linesCn.at(index)
        const block = `body.${String(index)}.text`
        if (!v1 || pairEn === undefined) machine.push(`${block}.en`)
        if (
          pairCn === undefined ||
          (drafted !== undefined && !original(pairCn, paragraphsOf(site)))
        )
          machine.push(`${block}.cn`)
        return {
          type: 'paragraph' as const,
          text: {
            en: pairEn ?? translate(`${key}:${block}.en`, 'cn', pairCn ?? '') ?? '',
            cn: pairCn ?? translate(`${key}:${block}.cn`, 'en', pairEn ?? '') ?? '',
          },
        }
      },
    )
    const own = [told?.photos ?? [], v1?.images ?? []].find((urls) => urls.length)
    const listed = match.photo?.url ?? cn?.cover
    const pictures = images(
      own ?? (listed ? [listed] : []),
      match.slug,
      own || !match.photo ? projectPhotos : [],
    ).map((picture, n) => (n === 0 && match.focus ? { ...picture, focus: match.focus } : picture))
    const title: Text = { en: titleEn ?? '', cn: titleCn ?? '' }
    const source: Source[] = [
      ...(v1 ? (['en-site'] as const) : []),
      ...(cn ? (['cn-site'] as const) : []),
    ]
    const date = told?.date ?? v1?.date ?? cn?.date
    if (!date) throw new Error(`News ${match.slug} has no date`)
    news.push({
      slug: match.slug,
      date,
      title,
      body: [
        ...paragraphs,
        ...pictures.map((picture) => ({ type: 'image' as const, image: picture })),
      ],
      ...(pictures[0] ? { cover: pictures[0] } : {}),
      hidden: false,
      machineTranslated: machine,
      source,
    })
    items.push({ kind: 'news', slug: match.slug, title, source, machineTranslated: machine, notes })
  }

  const v1Awards = new Map(
    sources.v1.awards.flatMap((award) => award.names.map((name) => [name, award])),
  )
  const known = new Set(matches.projects.map(({ slug }) => slug))
  const approvedAwards = new Map<string, { rank: number; shown: Prototype['awards'][number] }>()
  const unmatched: string[] = []
  prototype.awards.forEach((shown, rank) => {
    const projects = [shown.project, ...(shown.also ?? [])].filter((slug) => slug !== null)
    const unknown = projects.filter((slug) => !known.has(slug))
    if (unknown.length)
      throw new Error(`prototype.json names unknown projects: ${unknown.join(', ')}`)
    const found = matches.awards.filter(
      (award) =>
        award.year === shown.year &&
        award.body === shown.body &&
        (projects.length
          ? award.projects.some((slug) => projects.includes(slug))
          : !award.projects.length),
    )
    const chosen =
      found.length > Math.max(projects.length, 1)
        ? found.filter((award) => award.name.cn === shown.name.cn)
        : found
    if (!chosen.length) unmatched.push(`award ${String(shown.year)} ${shown.body} ${shown.name.en}`)
    for (const award of chosen) approvedAwards.set(award.id, { rank, shown })
  })
  const shown: { project: string; image: Image }[] = []
  const pictures = new Map<string, Image | undefined>()
  const newestFirst = matches.awards.toSorted((a, b) => b.year - a.year)
  for (const match of newestFirst) {
    const v1 = match.v1 ? v1Awards.get(match.v1) : undefined
    const honor = match.honor ? honors.get(match.honor) : undefined
    const shared = v1 !== undefined && v1.names.length > 1
    const v1Image = v1 ? [v1.image] : []
    const honorImages = honor?.images ?? []
    const own = images(
      [
        ...(match.photo ? [match.photo.url] : []),
        ...(shared ? [...honorImages, ...v1Image] : [...v1Image, ...honorImages]),
      ],
      match.id,
      match.projects.flatMap((slug) => projectUrls.get(slug) ?? []),
    )
    const gallery = projects
      .filter((project) => match.projects.includes(project.slug))
      .flatMap((project) => project.images)
    const same = (a: Image, b: Image) => {
      const [first, second] = [used.get(a.id), used.get(b.id)]
      return a.id === b.id || (first !== undefined && second !== undefined && sameAs(first, second))
    }
    const unseen = (candidate: Image) =>
      !shown.some((seen) => match.projects.includes(seen.project) && same(seen.image, candidate))
    const fine = (candidate: Image) => {
      const photo = used.get(candidate.id)
      return photo !== undefined && photo.width > photo.height && longSide(photo) >= LOW_RESOLUTION
    }
    const approvedPicture = approvedAwards.get(match.id)?.shown.picture
    const dropped = droppedFrom(match.projects)
    const approvedImage = approvedPicture ? images([approvedPicture], match.id).at(0) : undefined
    const approvedPhoto = approvedImage && used.get(approvedImage.id)
    const picture =
      (approvedPhoto && !dropped(approvedPhoto) ? approvedImage : undefined) ??
      [...own.filter(fine), ...gallery.filter(fine), ...own, ...gallery].find(unseen) ??
      own.at(0) ??
      gallery.at(0)
    pictures.set(match.id, picture)
    if (picture) shown.push(...match.projects.map((project) => ({ project, image: picture })))
  }
  const awards: Awards['awards'] = matches.awards.map((match) => {
    const v1 = match.v1 ? v1Awards.get(match.v1) : undefined
    const honor = match.honor ? honors.get(match.honor) : undefined
    const picture = pictures.get(match.id)
    const source: Source[] = [
      ...(v1 || match.v1News ? (['en-site'] as const) : []),
      ...(honor ? (['cn-site'] as const) : []),
      ...(match.drive ? (['drive'] as const) : []),
    ]
    const machine = [...(v1 || match.v1News ? [] : ['name.en']), ...(honor ? [] : ['name.cn'])]
    items.push({
      kind: 'award',
      slug: match.id,
      title: match.name,
      source,
      machineTranslated: machine,
      notes: match.note ? [match.note] : [],
    })
    return {
      id: match.id,
      year: match.year,
      name: { ...match.name, ...approvedAwards.get(match.id)?.shown.name },
      body: match.body,
      result: match.result ?? 'won',
      projects: match.projects,
      ...(picture ? { image: picture } : {}),
      source,
    }
  })

  const awardRank = (id: string) => approvedAwards.get(id)?.rank ?? Infinity
  awards.sort((a, b) => b.year - a.year || awardRank(a.id) - awardRank(b.id))

  const order: Record<string, string[]> = {}
  const rank = (slug: string) => {
    const index = prototype.projects.findIndex((project) => project.slug === slug)
    return index < 0 ? Infinity : index
  }
  for (const project of [...projects].sort(
    (a, b) => rank(a.slug) - rank(b.slug) || a.title.en.localeCompare(b.title.en),
  )) {
    ;(order[String(project.year ?? 'none')] ??= []).push(project.slug)
  }

  const slides = images(pages.slides, 'home', projectPhotos)
  if (pages.slideProjects && slides.length !== pages.slides.length)
    throw new Error('A home slide has no photo, so its project link would shift')
  const photo = images([pages.homePhoto], 'home', projectPhotos).at(0)
  const designerPhoto = images([pages.designerPhoto], 'home designer').at(0)
  const careersPhoto = images(pages.careersPhoto ? [pages.careersPhoto] : [], 'contact careers').at(
    0,
  )
  const careers: unknown = pages.contact.careers
  const files: Record<string, string> = {
    'categories.json': json(pages.categories),
    'offices.json': json(
      pages.offices.map((office) => {
        const url = pages.officePhotos[office.id]
        const picture = url ? images([url], `office ${office.id}`).at(0) : undefined
        return picture ? { ...office, photo: picture } : office
      }),
    ),
    'order.json': json(order),
    'awards.json': json({
      bodies: matches.bodies.map((body) => {
        const label = prototype.bodies[body.id]
        return label ? { ...body, name: { ...body.name, en: label } } : body
      }),
      awards,
    }),
    'pages/home.json': json({
      slides: slides.map((slide, n) => {
        const project = pages.slideProjects?.[n]
        return project ? { image: slide, project } : { image: slide }
      }),
      ...pages.home,
      ...(photo ? { photo } : {}),
      designer: {
        ...pages.home.designer,
        ...(designerPhoto ? { photo: { ...designerPhoto, focus: pages.designerPhotoFocus } } : {}),
      },
    }),
    'pages/contact.json': json(
      careersPhoto
        ? {
            ...pages.contact,
            careers: { ...(typeof careers === 'object' ? careers : {}), photo: careersPhoto },
          }
        : pages.contact,
    ),
    'pages/site.json': json(pages.site),
  }
  for (const project of projects) files[`projects/${project.slug}.json`] = json(project)
  for (const item of news) files[`news/${item.slug}.json`] = json(item)

  return {
    files,
    photos: [...used.values()].sort((a, b) => (a.url < b.url ? -1 : 1)),
    items,
    wanted,
    lowResolution,
    redirects: redirects(sources, matches),
    unmatched,
  }
}
