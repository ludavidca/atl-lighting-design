import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { validateContent, type Problem } from '../shared/schema/validate.ts'

const root = process.argv[2] ?? 'content'

const files = Object.fromEntries(
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((name) => !name.split(sep).some((part) => part.startsWith('_') || part.startsWith('.')))
    .filter((name) => statSync(join(root, name)).isFile())
    .map((name) => [
      relative(root, join(root, name)).split(sep).join('/'),
      readFileSync(join(root, name), 'utf8'),
    ]),
)

const { errors, warnings } = validateContent(files)
const line = (kind: string, { file, field, message }: Problem) =>
  `${kind}  ${file}${field ? `  ${field}` : ''}  ${message.en} / ${message.cn}`

for (const warning of warnings) console.warn(line('warning', warning))
for (const error of errors) console.error(line('error', error))
console.log(`${errors.length} errors, ${warnings.length} warnings in ${root}`)
process.exitCode = errors.length > 0 ? 1 : 0
