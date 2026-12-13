import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { addVitePlugin, defineNuxtModule } from '@nuxt/kit'
import { editorOnlyModules, findViolations, type Graph, type ModuleInfo } from './module-graph.ts'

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
            const info = this.getModuleInfo(id)!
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
            this.error(`Editor or Firebase code reaches public pages:\n${violations.join('\n')}`)
          }

          const editorOnly = editorOnlyModules(graph)
          const editorFiles = Object.values(bundle).flatMap((file) => {
            if (file.type !== 'chunk' || !file.moduleIds.every((id) => editorOnly.has(id)))
              return []
            const assets = file.viteMetadata
            return [
              file.fileName,
              ...(assets?.importedCss ?? []),
              ...(assets?.importedAssets ?? []),
            ]
          })
          mkdirSync(reportDir, { recursive: true })
          writeFileSync(join(reportDir, 'editor-files.json'), JSON.stringify(editorFiles))
        },
      },
      { server: false },
    )
  },
})
