import { readContent } from './lib/content-files.ts'
import { photoStore } from './lib/photo-source.ts'
import { photoFolder } from '../shared/schema/photos.ts'
import { fetchPhotos, referencedImages, type Source } from './lib/photos.ts'

const root = process.argv[2] ?? 'content'
const content = readContent(root)
if (content.kind === 'links') {
  console.error(`Content must not contain symbolic links: ${content.paths.join(', ')}`)
  process.exit(1)
}

const store = photoStore()
const source: Source = store ? { kind: 'store', store } : { kind: 'samples' }
const cache = `node_modules/.cache/${store ? 'photos' : 'photo-samples'}`
const references = referencedImages(content.files)
const { downloaded, missing } = await fetchPhotos(references, source, cache, 'public/photos')

for (const { file, image } of missing) {
  console.error(
    `${file}: photo ${image.id} has not been resized yet (nothing in derived/${photoFolder(image)})`,
  )
}
if (missing.length > 0) process.exit(1)
console.log(
  `${String(references.length)} photos used, ${String(downloaded)} files ${store ? 'downloaded' : 'made from samples (no Storage credentials)'}`,
)
