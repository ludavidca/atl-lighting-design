export type QueryTable = Record<string, Record<string, string>>

export function queryKey(params: URLSearchParams): string {
  return [...params]
    .map(([name, value]) => `${name}=${value}`)
    .sort()
    .join('&')
}

export function findOldAddress(table: Partial<QueryTable>, url: URL): string | undefined {
  return table[url.pathname]?.[queryKey(url.searchParams)]
}
