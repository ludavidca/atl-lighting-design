export interface QueryPage {
  param: string
  pages: Record<string, string>
  otherwise?: string
}
export type QueryTable = Record<string, QueryPage>

export function findOldAddress(table: QueryTable, address: string): string | undefined {
  const [path, query] = address.split('?', 2)
  if (!Object.hasOwn(table, path)) return undefined
  const { param, pages, otherwise } = table[path]
  const value = new URLSearchParams(query).get(param) ?? ''
  return Object.hasOwn(pages, value) ? pages[value] : otherwise
}
