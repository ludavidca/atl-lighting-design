import { describe, expect, it } from 'vitest'
import { editorOnlyModules, findViolations, isEditorChunk, type Graph } from './module-graph.ts'

const entry = '/site/node_modules/nuxt/entry.js'
const routes = 'virtual:nuxt:%23build%2Froutes.mjs'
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

  it('fails when a public page lazy-loads an editor component', () => {
    const wrapper = '\0/virtual:nuxt-component:lazy:AdminThing'
    const thing = '/site/layers/admin/app/components/AdminThing.vue'
    const lazy = graph({
      ...clean,
      [home]: [[wrapper]],
      [wrapper]: [[], [thing]],
      [thing]: [[firebase]],
    })
    expect(findViolations(lazy)).not.toEqual([])
    expect(editorOnlyModules(lazy)).toEqual(new Set([admin, thing, firebase]))
  })

  it.each([
    ['imports', [['/site/utils2/fb.ts'], []]],
    ['lazy-loads', [[], ['/site/utils2/fb.ts']]],
  ] as [string, [string[], string[]]][])(
    'fails when a public page %s a helper that imports Firebase',
    (_name, links) => {
      const indirect = { ...clean, [home]: links, '/site/utils2/fb.ts': [[firebase]] as [string[]] }
      expect(findViolations(graph(indirect))).not.toEqual([])
    },
  )

  it('fails when a public page loads an editor page itself', () => {
    expect(findViolations(graph({ ...clean, [home]: [[], [admin]] }))).not.toEqual([])
  })
})

describe('editor layouts and middleware can be used by name', () => {
  it.each([
    ['layouts', '/site/layers/admin/app/layouts/editor.vue'],
    ['middleware', '/site/layers/admin/app/middleware/guard.ts'],
  ])('fails when the %s registry offers an editor file to every page', (kind, file) => {
    const registry = `virtual:nuxt:%23build%2F${kind}.mjs`
    const named = graph({
      ...clean,
      [entry]: [[routes, registry]],
      [registry]: [[], [file]],
      [file]: [[firebase]],
    })
    expect(findViolations(named)).not.toEqual([])
  })
})

describe('editor chunks', () => {
  const editor = new Set([admin, firebase])

  it('still counts a chunk that holds a bundler helper', () => {
    expect(isEditorChunk(['\0rolldown/runtime.js', firebase, admin], editor)).toBe(true)
  })

  it.each([[[firebase, home]], [['\0rolldown/runtime.js']]])('does not count %j', (ids) => {
    expect(isEditorChunk(ids, editor)).toBe(false)
  })
})

it('counts a library only the editor imports, but not one public pages share', () => {
  const schema = '/site/shared/schema/locales.ts'
  const editorLibrary = '/site/node_modules/editor-library/index.js'
  const undescribed = '/site/node_modules/@firebase/util.js'
  const shared = graph({
    ...clean,
    [home]: [[schema]],
    [admin]: [[firebase, schema, editorLibrary]],
    [firebase]: [[undescribed]],
    [editorLibrary]: [[]],
  })
  expect(findViolations(shared)).toEqual([])
  expect(editorOnlyModules(shared)).toEqual(new Set([admin, firebase, editorLibrary, undescribed]))
})
