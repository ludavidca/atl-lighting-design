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

const isAdmin = (graph: Graph, id: string) => id.startsWith(`${graph.root}/layers/admin/`)

const isRestricted = (graph: Graph, id: string) => isAdmin(graph, id) || FIREBASE.test(id)

const isPublicSource = (graph: Graph, id: string) =>
  ['app', 'shared'].some((folder) => id.startsWith(`${graph.root}/${folder}/`))

const isPageMeta = (id: string) => id.includes('?macro=true')

function reach(graph: Graph, starts: string[], next: (info: ModuleInfo) => string[]) {
  const seen = new Set<string>()
  const queue = [...starts]
  while (queue.length) {
    const id = queue.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    const info = graph.modules.get(id)
    if (info) queue.push(...next(info))
  }
  return seen
}

export function findViolations(graph: Graph): string[] {
  const violations = new Set<string>()
  const relative = (id: string) => id.replace(`${graph.root}/`, '')

  for (const id of reach(graph, graph.entries, (info) => info.imports)) {
    if (isRestricted(graph, id) && !isPageMeta(id)) {
      violations.add(`every page loads ${relative(id)}`)
    }
  }

  for (const info of graph.modules.values()) {
    if (!isPublicSource(graph, info.id)) continue
    for (const target of [...info.imports, ...info.dynamicImports]) {
      if (isRestricted(graph, target)) {
        violations.add(`${relative(info.id)} imports ${relative(target)}`)
      }
    }
  }

  return [...violations]
}

export function editorOnlyModules(graph: Graph): Set<string> {
  const all = (info: ModuleInfo) => [...info.imports, ...info.dynamicImports]
  const publicRoots = [...graph.modules.keys()].filter((id) => isPublicSource(graph, id))
  const usedByPublic = reach(graph, [...graph.entries, ...publicRoots], (info) =>
    all(info).filter((id) => !isRestricted(graph, id) || isPageMeta(id)),
  )
  const adminRoots = [...graph.modules.keys()].filter((id) => isRestricted(graph, id))
  const usedByEditor = reach(graph, adminRoots, all)

  return new Set([...usedByEditor].filter((id) => !usedByPublic.has(id) && !isPageMeta(id)))
}
