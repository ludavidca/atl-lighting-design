import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { addVitePlugin, defineNuxtModule } from '@nuxt/kit'
import {
  editorOnlyModules,
  findViolations,
  isEditorChunk,
  type Graph,
  type ModuleInfo,
} from './module-graph.ts'

export default defineNuxtModule({
  meta: { name: 'public-boundary' },
  setup(_options, nuxt) {
    const root = nuxt.options.rootDir
    const reportDir = join(root, 'node_modules/.cache/public-boundary')

    addVitePlugin(
      {
        name: 'public-boundary',
        apply: 'build',
        generateBundle(_output, bundle) {
          const modules = new Map<string, ModuleInfo>()
          const entries: string[] = []
          for (const id of this.getModuleIds()) {
            const info = this.getModuleInfo(id)
            if (!info) continue
            modules.set(id, {
              id,
              imports: [...info.importedIds],
              dynamicImports: [...info.dynamicallyImportedIds],
            })
            if (info.isEntry) entries.push(id)
          }
          const graph: Graph = { modules, entries, root }

          const violations = findViolations(graph)
          if (violations.length) {
            const hint = violations.some((chain) =>
              /layers\/admin\/app\/(layouts|middleware)\//.test(chain),
            )
              ? '\nAny page can use a layout or named middleware by its name, so the editor layer cannot have them. Do the job in a component that editor pages use.'
              : ''
            this.error(
              `Editor or Firebase code reaches public pages:\n${violations.join('\n')}${hint}`,
            )
          }

          const editorOnly = editorOnlyModules(graph)
          const chunks = Object.values(bundle).filter((file) => file.type === 'chunk')
          const editorChunks = chunks.filter((chunk) =>
            isEditorChunk(
              [...chunk.moduleIds, ...(chunk.facadeModuleId ? [chunk.facadeModuleId] : [])],
              editorOnly,
            ),
          )
          const loadedByPublic = new Set(
            chunks
              .filter((chunk) => !editorChunks.includes(chunk))
              .flatMap((chunk) => chunk.imports),
          )
          const editorFiles = editorChunks
            .filter((chunk) => !loadedByPublic.has(chunk.fileName))
            .flatMap((chunk) => [
              chunk.fileName,
              ...(chunk.viteMetadata?.importedCss ?? []),
              ...(chunk.viteMetadata?.importedAssets ?? []),
            ])
          mkdirSync(reportDir, { recursive: true })
          writeFileSync(join(reportDir, 'editor-files.json'), JSON.stringify(editorFiles))
        },
      },
      { server: false },
    )
  },
})
