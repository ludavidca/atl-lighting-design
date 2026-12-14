export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length)
    return [...items]
  const next = [...items]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export function removeAt<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, at) => at !== index)
}

export function replaceAt<T>(items: readonly T[], index: number, item: T): T[] {
  return items.map((old, at) => (at === index ? item : old))
}

export function withoutMark(marks: readonly string[] | undefined, path: string): string[] {
  return (marks ?? []).filter((mark) => mark !== path)
}
