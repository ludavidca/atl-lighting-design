import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const FINDER = '.DS_Store'

export type ContentFiles =
  { kind: 'read'; files: Record<string, string> } | { kind: 'links'; paths: string[] }

export function readContent(root: string): ContentFiles {
  const entries = readdirSync(root, { recursive: true, withFileTypes: true }).map((entry) => ({
    entry,
    path: relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'),
  }))
  const links = entries.filter(({ entry }) => entry.isSymbolicLink()).map(({ path }) => path)
  if (links.length > 0) return { kind: 'links', paths: links }
  return {
    kind: 'read',
    files: Object.fromEntries(
      entries
        .filter(({ entry }) => entry.isFile() && entry.name !== FINDER)
        .map(({ path }) => [path, readFileSync(join(root, path), 'utf8')]),
    ),
  }
}
