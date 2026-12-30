import { readAwards } from './awards'
import { alike, discardPath, readFile, startDraft, writeFile, type Draft } from './draft'
import { listProjects, readOrder, withoutSlug, yearKey } from './editing'
import { readPage, updatePage } from './pages'
import type { ChangeLine } from './publishing'

const ORDER_FILE = 'order.json'
const AWARDS_FILE = 'awards.json'
const HOME_FILE = 'pages/home.json'

const tidy = (draft: Draft, path: string): Draft =>
  alike(readFile(draft, path), readFile(startDraft(draft.base), path))
    ? discardPath(draft, path)
    : draft

const keyOf = (order: Record<string, string[]>, slug: string) =>
  Object.keys(order).find((key) => order[key]?.includes(slug))

function placeAsLive(draft: Draft, slug: string): Draft {
  const current = readOrder(draft)
  const live = readOrder(startDraft(draft.base))
  const liveKey = keyOf(live, slug)
  if (liveKey === undefined || keyOf(current, slug) === liveKey) return draft
  const order = withoutSlug(current, slug)
  const at = live[liveKey]?.indexOf(slug) ?? 0
  order[liveKey] = (order[liveKey] ?? []).toSpliced(at, 0, slug)
  return writeFile(draft, ORDER_FILE, order)
}

function repair(draft: Draft): Draft {
  const projects = new Map(
    listProjects(draft).map((item) => [item.slug, yearKey(item.year ?? null)]),
  )
  const order = readOrder(draft)
  const fixed: Record<string, string[]> = {}
  for (const slugs of Object.values(order))
    for (const slug of slugs) {
      const right = projects.get(slug)
      if (right !== undefined) fixed[right] = [...(fixed[right] ?? []), slug]
    }
  for (const [slug, key] of projects)
    if (keyOf(order, slug) === undefined) fixed[key] = [...(fixed[key] ?? []), slug]
  const awards = readAwards(draft)
  const withOrder = writeFile(draft, ORDER_FILE, alike(fixed, order) ? order : fixed)
  const withAwards = writeFile(withOrder, AWARDS_FILE, {
    ...awards,
    awards: awards.awards.map((award) => {
      const kept = award.projects?.filter((slug) => projects.has(slug))
      return kept && kept.length !== award.projects?.length ? { ...award, projects: kept } : award
    }),
  })
  const withSlides = updatePage(withAwards, HOME_FILE, (page) => ({
    ...page,
    slides: page.slides.map((slide) => {
      if (slide.project === undefined || projects.has(slide.project)) return slide
      const { project: _gone, ...unlinked } = slide
      return unlinked
    }),
  }))
  return [ORDER_FILE, AWARDS_FILE, HOME_FILE].reduce(tidy, withSlides)
}

function relink(draft: Draft, slug: string): Draft {
  const live = startDraft(draft.base)
  const liveAwards = new Map(readAwards(live).awards.map((award) => [award.id, award.projects]))
  const pointed = new Set(
    readPage(live, HOME_FILE)
      ?.slides.filter((slide) => slide.project === slug)
      .map((slide) => slide.image.id),
  )
  const awards = readAwards(draft)
  const withAwards = writeFile(draft, AWARDS_FILE, {
    ...awards,
    awards: awards.awards.map((award) => {
      const at = liveAwards.get(award.id)?.indexOf(slug) ?? -1
      const projects = award.projects ?? []
      return at === -1 || projects.includes(slug)
        ? award
        : { ...award, projects: projects.toSpliced(at, 0, slug) }
    }),
  })
  return updatePage(withAwards, HOME_FILE, (page) => ({
    ...page,
    slides: page.slides.map((slide) =>
      pointed.has(slide.image.id) && slide.project === undefined
        ? { ...slide, project: slug }
        : slide,
    ),
  }))
}

export function discardLine(draft: Draft, line: ChangeLine): Draft {
  const next = discardPath(draft, line.path)
  if (!line.project) return repair(next)
  const placed = placeAsLive(next, line.project)
  return repair(line.kind === 'deleted' ? relink(placed, line.project) : placed)
}
