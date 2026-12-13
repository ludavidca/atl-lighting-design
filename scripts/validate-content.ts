import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { validateContent, type Problem } from '../shared/schema/validate.ts'

const root = process.argv[2] ?? 'content'
const FINDER = '.DS_Store'

const entries = readdirSync(root, { recursive: true, withFileTypes: true }).map((entry) => ({
  entry,
  path: relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'),
}))

const links = entries.filter(({ entry }) => entry.isSymbolicLink())

if (links.length > 0) {
  for (const { path } of links) {
    console.error(`error  ${path}  Content must not be a symbolic link / 内容不能是符号链接`)
  }
  process.exit(1)
}

const files = Object.fromEntries(
  entries
    .filter(({ entry }) => entry.isFile() && entry.name !== FINDER)
    .map(({ path }) => [path, readFileSync(join(root, path), 'utf8')]),
)

const { errors, warnings } = validateContent(files, { photos: 'skip' })
const line = (kind: string, { file, field, message }: Problem) =>
  `${kind}  ${file}${field ? `  ${field}` : ''}  ${message.en} / ${message.cn}`

for (const warning of warnings) console.warn(line('warning', warning))
for (const error of errors) console.error(line('error', error))
console.log(`${String(errors.length)} errors, ${String(warnings.length)} warnings in ${root}`)
process.exitCode = errors.length > 0 ? 1 : 0
