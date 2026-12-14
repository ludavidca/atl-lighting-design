import type { Awards, Text } from '../../../../shared/schema/content'
import { readFile, writeFile, type Draft } from './draft'
import { slugFromName } from './editing'

export type Award = Omit<Awards['awards'][number], 'projects'> & { projects?: string[] }
export type AwardsFile = Omit<Awards, 'awards'> & { awards: Award[] }

const AWARDS = 'awards.json'
const NEW_AWARD = 'new-award'

export const readAwards = (draft: Draft): AwardsFile =>
  (readFile(draft, AWARDS) as AwardsFile | null) ?? { bodies: [], awards: [] }

const writeAwards = (draft: Draft, file: AwardsFile) => writeFile(draft, AWARDS, file)

export function awardYears(awards: readonly Award[]): { year: number; items: Award[] }[] {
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
    name: { en: '', cn: '' },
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

export function setInternational(draft: Draft, id: string, international: boolean): Draft {
  const file = readAwards(draft)
  return writeAwards(draft, {
    ...file,
    bodies: file.bodies.map((body) => (body.id === id ? { ...body, international } : body)),
  })
}

export function addBody(draft: Draft, name: Text): { draft: Draft; id: string } {
  const file = readAwards(draft)
  const id = slugFromName(
    name.en,
    file.bodies.map((body) => body.id),
    'body',
  )
  return {
    draft: writeAwards(draft, {
      ...file,
      bodies: [...file.bodies, { id, name, international: false }],
    }),
    id,
  }
}
