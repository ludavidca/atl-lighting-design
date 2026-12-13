export interface ModuleInfo {
  id: string
  imports: string[]
  dynamicImports: string[]
}

export interface Graph {
  modules: ReadonlyMap<string, ModuleInfo>
  entries: string[]
  root: string
}

const FIREBASE = /\/node_modules\/(@firebase|firebase|firebaseui|vuefire|nuxt-vuefire)\//
const NUXT_REGISTRY = /^virtual:nuxt:.*(routes|layouts|middleware)\.mjs$/
const EDITOR_ROUTE = /\/layers\/admin\/app\/(pages|layouts|middleware)\//

const isRestricted = (graph: Graph, id: string) =>
  id.startsWith(`${graph.root}/layers/admin/`) || FIREBASE.test(id)

const isPublicSource = (graph: Graph, id: string) =>
  ['app', 'shared'].some((folder) => id.startsWith(`${graph.root}/${folder}/`))

const isPageMeta = (id: string) => id.includes('?macro=true')

function publicModules(graph: Graph) {
  const importers = new Map<string, string | undefined>()
  const queue: string[] = []
  const visit = (id: string, importer?: string) => {
    if (importers.has(id)) return
    importers.set(id, importer)
    queue.push(id)
  }

  const sources = [...graph.modules.keys()].filter((id) => isPublicSource(graph, id))
  for (const id of [...graph.entries, ...sources]) visit(id)

  while (queue.length) {
    const id = queue.pop()!
    if (isRestricted(graph, id) && !isPageMeta(id)) continue
    const info = graph.modules.get(id)
    if (!info) continue
    for (const target of info.imports) visit(target, id)
    for (const target of info.dynamicImports) {
      if (!(NUXT_REGISTRY.test(id) && EDITOR_ROUTE.test(target))) visit(target, id)
    }
  }

  return importers
}

export function findViolations(graph: Graph): string[] {
  const importers = publicModules(graph)
  const relative = (id: string) => id.replace('\0', '').replace(`${graph.root}/`, '')
  const chain = (id: string): string[] => {
    const importer = importers.get(id)
    return importer === undefined ? [relative(id)] : [...chain(importer), relative(id)]
  }

  return [...importers.keys()]
    .filter((id) => isRestricted(graph, id) && !isPageMeta(id))
    .map((id) => chain(id).join(' > '))
}

export function editorOnlyModules(graph: Graph): Set<string> {
  const usedByPublic = publicModules(graph)
  const editor = new Set([...graph.modules.keys()].filter((id) => isRestricted(graph, id)))
  for (const id of editor) {
    const info = graph.modules.get(id)
    for (const target of [...(info?.imports ?? []), ...(info?.dynamicImports ?? [])]) {
      editor.add(target)
    }
  }

  return new Set(
    [...editor].filter(
      (id) => !isPageMeta(id) && (isRestricted(graph, id) || !usedByPublic.has(id)),
    ),
  )
}

export function isEditorChunk(moduleIds: string[], editorOnly: ReadonlySet<string>) {
  const own = moduleIds.filter((id) => !id.startsWith('\0rolldown/'))
  return own.length > 0 && own.every((id) => editorOnly.has(id))
}
