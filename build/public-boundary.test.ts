import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Nuxt } from 'nuxt/schema'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

interface Context {
  getModuleIds: () => IterableIterator<string>
  getModuleInfo: (id: string) => {
    importedIds: string[]
    dynamicallyImportedIds: string[]
    isEntry: boolean
  } | null
  error: (message: string) => never
}

interface Chunk {
  type: 'chunk'
  fileName: string
  moduleIds: string[]
  facadeModuleId: string | null
  imports: string[]
  viteMetadata?: { importedCss: Set<string>; importedAssets: Set<string> }
}

type Bundle = Record<string, Chunk | { type: 'asset'; fileName: string }>

interface BoundaryPlugin {
  generateBundle: (this: Context, output: object, bundle: Bundle) => void
}

const plugins: BoundaryPlugin[] = []

vi.mock('@nuxt/kit', () => ({
  defineNuxtModule:
    (module: { setup: (options: object, nuxt: Nuxt) => void }) => (options: object, nuxt: Nuxt) => {
      module.setup(options, nuxt)
    },
  addVitePlugin: (plugin: BoundaryPlugin) => {
    plugins.push(plugin)
  },
}))

const { default: publicBoundary } = await import('./public-boundary.ts')

const root = mkdtempSync(join(realpathSync(tmpdir()), 'atl-boundary-'))

beforeAll(async () => {
  await publicBoundary({}, { options: { rootDir: root } } as Nuxt)
})

afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

const at = (path: string) => `${root}/${path}`
const entry = '/node_modules/nuxt/entry.js'
const routes = 'virtual:nuxt:%23build%2Froutes.mjs'
const home = at('app/pages/index.vue')
const admin = at('layers/admin/app/pages/admin/index.vue')
const firebase = '/node_modules/firebase/auth.js'
const links: Record<string, string[]> = {
  [entry]: [routes],
  [routes]: [`lazy:${home}`, `lazy:${admin}`],
  [home]: [],
  [admin]: [firebase],
  [firebase]: [],
}

function build(changes: Record<string, string[]>, bundle: Bundle = {}) {
  const modules = new Map(Object.entries({ ...links, ...changes }))
  const context: Context = {
    getModuleIds: () => [...modules.keys(), '\0virtual:unknown'][Symbol.iterator](),
    getModuleInfo: (id) => {
      const targets = modules.get(id)
      if (!targets) return null
      const lazy = targets.filter((target) => target.startsWith('lazy:'))
      return {
        importedIds: targets.filter((target) => !lazy.includes(target)),
        dynamicallyImportedIds: lazy.map((target) => target.slice('lazy:'.length)),
        isEntry: id === entry,
      }
    },
    error: (message) => {
      throw new Error(message)
    },
  }
  for (const plugin of plugins) plugin.generateBundle.call(context, {}, bundle)
  return JSON.parse(
    readFileSync(join(root, 'node_modules/.cache/public-boundary/editor-files.json'), 'utf8'),
  ) as string[]
}

const chunk = (moduleIds: string[], extra: Partial<Chunk> = {}): Chunk => ({
  type: 'chunk',
  fileName: '',
  moduleIds,
  facadeModuleId: null,
  imports: [],
  ...extra,
})

it('lists the files only the editor loads, skipping editor chunks a public page also loads', () => {
  const files = build(
    {},
    {
      'home.js': chunk([home], { facadeModuleId: home, imports: ['shared.js'] }),
      'admin.js': chunk([admin], {
        fileName: 'admin.js',
        facadeModuleId: admin,
        viteMetadata: {
          importedCss: new Set(['admin.css']),
          importedAssets: new Set(['lock.svg']),
        },
      }),
      'firebase.js': chunk([firebase], { fileName: 'firebase.js' }),
      'shared.js': chunk([firebase], { fileName: 'shared.js' }),
      'main.css': { type: 'asset', fileName: 'main.css' },
    },
  )
  expect(files).toEqual(['admin.js', 'admin.css', 'lock.svg', 'firebase.js'])
})

it('stops the build when a public page reaches Firebase', () => {
  expect(() => build({ [home]: [firebase] })).toThrow(
    /reaches public pages:\n.*index\.vue > \/node_modules\/firebase\/auth\.js$/,
  )
})
