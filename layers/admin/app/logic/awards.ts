import type { Awards, Text } from '../../../../shared/schema/content'
import { readFile, writeFile, type Draft, type Draftable } from './draft'
import { slugFromName } from './editing'
import { fieldProblems, problemFor, problems } from './publishing'
import { blank, type Side } from './text'

export type Award = Draftable<Awards['awards'][number], 'projects' | 'source'>
type AwardBody = Awards['bodies'][number]
export type AwardsFile = Omit<Awards, 'awards'> & { awards: Award[] }

const AWARDS = 'awards.json'
const NEW_AWARD = 'new-award'

export const readAwards = (draft: Draft): AwardsFile =>
  (readFile(draft, AWARDS) as AwardsFile | null) ?? { bodies: [], awards: [] }

const writeAwards = (draft: Draft, file: AwardsFile) => writeFile(draft, AWARDS, file)

export function awardsByYear(awards: readonly Award[]): { year: number; items: Award[] }[] {
  return [...new Set(awards.map((award) => award.year))]
    .sort((a, b) => b - a)
    .map((year) => ({ year, items: awards.filter((award) => award.year === year) }))
}

export function findAward(draft: Draft, id: string): Award | undefined {
  return readAwards(draft).awards.find((award) => award.id === id)
}

export function moveAward(draft: Draft, id: string, year: number, index: number): Draft {
  const file = readAwards(draft)
  const award = file.awards.find((item) => item.id === id)
  if (!award) return draft
  const rest = file.awards.filter((item) => item.id !== id)
  const peers = rest.filter((item) => item.year === year)
  const before = peers[index]
  const after = peers.at(-1)
  const at = before
    ? rest.indexOf(before)
    : after
      ? rest.indexOf(after) + 1
      : rest.findIndex((item) => item.year < year)
  const awards = [...rest]
  awards.splice(at === -1 ? awards.length : at, 0, { ...award, year })
  return writeAwards(draft, { ...file, awards })
}

export type AwardOverride = 'displayTitle' | 'citation'

export function setOverride(award: Award, field: AwardOverride, side: Side, value: string): Award {
  const next = { ...award[field], [side]: value }
  const kept = Object.fromEntries(
    (['en', 'cn'] as const).flatMap((key) => (next[key]?.trim() ? [[key, next[key]]] : [])),
  )
  if (Object.keys(kept).length) return { ...award, [field]: kept }
  const { [field]: _gone, ...rest } = award
  return rest
}

export function updateAward(draft: Draft, id: string, change: (award: Award) => Award): Draft {
  const file = readAwards(draft)
  if (!file.awards.some((award) => award.id === id)) return draft
  return writeAwards(draft, {
    ...file,
    awards: file.awards.map((award) => (award.id === id ? change(award) : award)),
  })
}

export function addAward(draft: Draft, year: number): { draft: Draft; id: string } {
  const file = readAwards(draft)
  const id = slugFromName(
    '',
    file.awards.map((award) => award.id),
    NEW_AWARD,
  )
  const award: Award = {
    id,
    year,
    name: blank(),
    body: file.bodies[0]?.id ?? '',
    result: 'won',
    projects: [],
  }
  return {
    draft: moveAward(writeAwards(draft, { ...file, awards: [award, ...file.awards] }), id, year, 0),
    id,
  }
}

export function deleteAward(draft: Draft, id: string): Draft {
  const file = readAwards(draft)
  return writeAwards(draft, { ...file, awards: file.awards.filter((award) => award.id !== id) })
}

export function toggleProject(award: Award, slug: string): Award {
  const projects = award.projects ?? []
  return {
    ...award,
    projects: projects.includes(slug)
      ? projects.filter((item) => item !== slug)
      : [...projects, slug],
  }
}

export function updateBody(
  draft: Draft,
  id: string,
  change: (body: AwardBody) => AwardBody,
): Draft {
  const file = readAwards(draft)
  return writeAwards(draft, {
    ...file,
    bodies: file.bodies.map((body) => (body.id === id ? change(body) : body)),
  })
}

export function deleteBody(draft: Draft, id: string): Draft | 'in-use' {
  const file = readAwards(draft)
  if (file.awards.some((award) => award.body === id)) return 'in-use'
  return writeAwards(draft, { ...file, bodies: file.bodies.filter((body) => body.id !== id) })
}

function addBody(draft: Draft, name: Text): { draft: Draft; id: string } {
  const file = readAwards(draft)
  const id = slugFromName(
    name.en,
    file.bodies.map((body) => body.id),
    'body',
  )
  const body = { id, name, international: false }
  return { draft: writeAwards(draft, { ...file, bodies: [...file.bodies, body] }), id }
}

export function giveNewBody(draft: Draft, award: string, name: Text): Draft {
  const added = addBody(draft, name)
  return updateAward(added.draft, award, (item) => ({ ...item, body: added.id }))
}

export function newBodyProblems(draft: Draft, name: Text): Partial<Record<Side, Text>> {
  const found = fieldProblems(problems(addBody(draft, name).draft), AWARDS)
  const field = `bodies.${String(readAwards(draft).bodies.length)}.name`
  return { en: problemFor(found, `${field}.en`), cn: problemFor(found, `${field}.cn`) }
}
