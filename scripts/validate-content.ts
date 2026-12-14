import { validateContent, type Problem } from '../shared/schema/validate.ts'
import { readContent } from './lib/content-files.ts'
import { photoStore } from './lib/photo-source.ts'
import { uploadedIds } from './lib/photos.ts'

const root = process.argv[2] ?? 'content'
const content = readContent(root)

if (content.kind === 'links') {
  for (const path of content.paths) {
    console.error(`error  ${path}  Content must not be a symbolic link / 内容不能是符号链接`)
  }
  process.exit(1)
}

const store = photoStore()
if (!store) console.warn('Photos not checked: no Storage credentials / 未检查照片：没有存储凭据')
const photos = store ? await uploadedIds(store) : 'skip'

const { errors, warnings } = validateContent(content.files, { photos })
const line = (kind: string, { file, field, message }: Problem) =>
  `${kind}  ${file}${field ? `  ${field}` : ''}  ${message.en} / ${message.cn}`

for (const warning of warnings) console.warn(line('warning', warning))
for (const error of errors) console.error(line('error', error))
console.log(`${String(errors.length)} errors, ${String(warnings.length)} warnings in ${root}`)
process.exitCode = errors.length > 0 ? 1 : 0
