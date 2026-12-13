import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateContent } from './validate.ts'

const root = 'content/_samples'
const samples = Object.fromEntries(
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.json'))
    .map((name) => [name.split('\\').join('/'), readFileSync(join(root, name), 'utf8')]),
)

describe('T002-1 samples', () => {
  it('pass, warning only about the project with no year or description', () => {
    const { errors, warnings } = validateContent(samples, { photos: 'skip' })
    expect(errors).toEqual([])
    expect(warnings.map((w) => `${w.file} ${w.field}`)).toEqual([
      'projects/han-culture-museum.json year',
      'projects/han-culture-museum.json description',
    ])
  })

  it('include every content file and both folders', () => {
    expect(Object.keys(samples).sort()).toEqual([
      'awards.json',
      'categories.json',
      'news/ies-awards-2026.json',
      'offices.json',
      'order.json',
      'pages/contact.json',
      'pages/home.json',
      'pages/site.json',
      'projects/fangxia-hotel.json',
      'projects/han-culture-museum.json',
    ])
  })

  it('pass with every photo they use known', () => {
    const text = Object.values(samples).join('\n')
    const ids = new Set(
      [...text.matchAll(/"id": "([0-9a-f]{16})"/g)].flatMap(([, id]) => (id ? [id] : [])),
    )
    expect(ids.size).toBeGreaterThan(5)
    expect(validateContent(samples, { photos: ids }).errors).toEqual([])
  })
})

describe('the schema runs in the site, the editor and the functions', () => {
  it('imports nothing but zod and its own files', () => {
    const sources = readdirSync('shared/schema').filter((name) => !name.includes('test'))
    for (const name of sources) {
      const imports = [
        ...readFileSync(join('shared/schema', name), 'utf8').matchAll(/from '([^']+)'/g),
      ]
      for (const [, from] of imports) expect(from, name).toMatch(/^(zod|\.\/[\w-]+\.ts)$/)
    }
  })
})
