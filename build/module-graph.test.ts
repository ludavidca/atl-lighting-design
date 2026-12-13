import { describe, expect, it } from 'vitest'
import { editorOnlyModules, findViolations, type Graph } from './module-graph.ts'

const entry = '/site/node_modules/nuxt/entry.js'
const routes = 'virtual:routes'
const home = '/site/app/pages/index.vue'
const admin = '/site/layers/admin/app/pages/admin/index.vue'
const firebase = '/site/node_modules/firebase/auth.js'

function graph(links: Record<string, [string[], string[]?]>): Graph {
  const modules = new Map(
    Object.entries(links).map(([id, [imports, dynamicImports = []]]) => [
      id,
      { id, imports, dynamicImports },
    ]),
  )
  return { modules, entries: [entry], root: '/site' }
}

const clean: Parameters<typeof graph>[0] = {
  [entry]: [[routes]],
  [routes]: [[], [home, admin]],
  [home]: [[]],
  [admin]: [[firebase]],
  [firebase]: [[]],
}

describe('T001-5 editor and Firebase code stay off public pages', () => {
  it('allows the editor to load Firebase on its own route', () => {
    expect(findViolations(graph(clean))).toEqual([])
    expect(editorOnlyModules(graph(clean))).toEqual(new Set([admin, firebase]))
  })

  it.each([
    ['imports the editor', { [home]: [[admin]] }],
    ['lazy-loads Firebase', { [home]: [[], [firebase]] }],
    ['gets an editor plugin on every page', { [routes]: [[admin], [home]] }],
  ] as [string, Parameters<typeof graph>[0]][])('fails when a public page %s', (_name, change) => {
    expect(findViolations(graph({ ...clean, ...change }))).not.toEqual([])
  })
})
