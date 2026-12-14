import { photoFolder } from '../shared/schema/photos.ts'
import { readContent } from './lib/content-files.ts'
import { photoStore } from './lib/photo-source.ts'
import { fetchPhotos, referencedImages, type Source } from './lib/photos.ts'

const roots = process.argv.length > 2 ? process.argv.slice(2) : ['content']
const contents = roots.map((root) => readContent(root))
const files: Record<string, string> = {}
for (const [i, content] of contents.entries()) {
  if (content.kind === 'links') {
    for (const path of content.paths) {
      console.error(`error  ${path}  Content must not be a symbolic link / 内容不能是符号链接`)
    }
    process.exit(1)
  }
  for (const [path, text] of Object.entries(content.files)) files[`${roots[i]!}/${path}`] = text
}

const store = photoStore()
if (!store && process.env.REQUIRE_PHOTOS === '1') {
  console.error(
    'REQUIRE_PHOTOS is set but there are no Storage credentials / 已要求照片，但没有存储凭据',
  )
  process.exit(1)
}
const source: Source = store ? { kind: 'store', store } : { kind: 'samples' }
const cache = `node_modules/.cache/${store ? 'photos' : 'photo-samples'}`
const references = referencedImages(files)
const { downloaded, missing } = await fetchPhotos(references, source, cache, 'public/photos')

for (const { file, image } of missing) {
  console.error(
    `error  ${file}  Photo ${image.id} has not been resized yet (derived/${photoFolder(image)}) / 照片 ${image.id} 尚未生成尺寸`,
  )
}
if (missing.length > 0) process.exit(1)
console.log(
  store
    ? `${String(references.length)} photos used, ${String(downloaded)} files downloaded / 使用 ${String(references.length)} 张照片，下载 ${String(downloaded)} 个文件`
    : `${String(references.length)} photos used, samples made (no Storage credentials) / 使用 ${String(references.length)} 张照片，已生成样张（没有存储凭据）`,
)
