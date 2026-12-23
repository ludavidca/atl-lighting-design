import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { render } from '../../functions/src/photos/resize.ts'
import { MAX_DERIVED_BYTES, MAX_PHOTO_BYTES, photoWidths } from '../../shared/schema/photos.ts'
import { CACHE } from './cache.ts'
import { readContent } from '../lib/content-files.ts'
import { fitted, merge, photoId } from './merge.ts'
import { isDownloaded, shot, type Downloaded, type Shot } from './photos.ts'
import { report } from './report.ts'
import { validateContent } from '../../shared/schema/validate.ts'
import {
  matches,
  pages,
  prototype,
  readJson,
  shots as shotsFile,
  shrunkPhotos,
  translations,
  type Shrunk,
} from './schema.ts'
import { readSources } from './sources.ts'
import { unaccounted, unredirected } from './audit.ts'

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'content' },
    report: { type: 'string' },
    site: { type: 'string' },
    force: { type: 'boolean', default: false },
  },
})

const sources = readSources()
const table = readJson('scripts/migrate/matches.json', matches)
const text = readJson('scripts/migrate/pages.json', pages)

const shotRecord = '.cache/migrate/shots-v2.json'
const saved = existsSync(shotRecord)
  ? shotsFile.safeParse(JSON.parse(readFileSync(shotRecord, 'utf8')))
  : undefined
const shots = new Map<string, Shot>(saved?.success ? Object.entries(saved.data) : [])
const unseen = sources.photos.filter(isDownloaded).filter((photo) => !shots.has(photo.sha256))
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = unseen.shift(); next; next = unseen.shift())
      shots.set(next.sha256, await shot(readFileSync(join(CACHE, next.sha256))))
  }),
)
writeFileSync(shotRecord, JSON.stringify(Object.fromEntries(shots)))

const merged = merge(
  sources,
  table,
  text,
  readJson('scripts/migrate/translations.json', translations),
  shots,
  readJson('scripts/migrate/prototype.json', prototype),
)

const gaps = [...unaccounted(sources, table), ...unredirected(sources.cn.links, merged.redirects)]
if (gaps.length > 0) {
  console.error(`Not matched, left out or redirected:\n${gaps.join('\n')}`)
  process.exit(1)
}

if (merged.wanted.length > 0) {
  const path = '.cache/migrate/wanted.json'
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(merged.wanted, null, 1)}\n`)
  console.error(`${String(merged.wanted.length)} texts need translating; listed in ${path}`)
  process.exit(1)
}

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
const fingerprintOf = (files: Record<string, string>) =>
  sha256(JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))))
const record = 'scripts/migrate/last-output.txt'

if (existsSync(values.out) && !values.force) {
  const current = readContent(values.out)
  const last = existsSync(record) ? readFileSync(record, 'utf8').trim() : ''
  if (current.kind !== 'read' || fingerprintOf(current.files) !== last) {
    console.error(
      `${values.out} has changed since the last migration (an editor may have published). Nothing was written. Pass --force to replace it.`,
    )
    process.exit(1)
  }
}

const { errors } = validateContent(merged.files, { photos: 'skip' })
if (errors.length) {
  for (const { file, field, message } of errors)
    console.error(`error  ${file}  ${field}  ${message.en}`)
  console.error('The migrated content is invalid. Nothing was written.')
  process.exit(1)
}
for (const entry of merged.unmatched) console.warn(`prototype.json: ${entry} matches nothing`)

const staging = `${values.out}.migrating`
const previous = `${values.out}.previous`
rmSync(staging, { recursive: true, force: true })
for (const [file, content] of Object.entries(merged.files)) {
  mkdirSync(dirname(join(staging, file)), { recursive: true })
  writeFileSync(join(staging, file), content)
}
rmSync(previous, { recursive: true, force: true })
if (existsSync(values.out)) renameSync(values.out, previous)
renameSync(staging, values.out)
rmSync(previous, { recursive: true, force: true })
writeFileSync(record, `${fingerprintOf(merged.files)}\n`)

writeFileSync('scripts/migrate/redirects.json', `${JSON.stringify(merged.redirects, null, 2)}\n`)

const upload = '.cache/migrate/upload'
let rendered = 0

const shrunkRecord = '.cache/migrate/shrunk.json'
const shrunk = new Map<string, Shrunk>(
  existsSync(shrunkRecord) ? Object.entries(readJson(shrunkRecord, shrunkPhotos)) : [],
)

async function underLimit(id: string, original: Buffer): Promise<Buffer> {
  if (original.length <= MAX_PHOTO_BYTES) return original
  for (let quality = 92; quality >= 60; quality -= 4) {
    const smaller = await sharp(original, { limitInputPixels: false })
      .autoOrient()
      .jpeg({ quality })
      .toBuffer()
    if (smaller.length <= MAX_PHOTO_BYTES) {
      shrunk.set(id, { from: original.length, to: smaller.length, quality })
      return smaller
    }
  }
  throw new Error(`Photo ${id} stays over the upload limit even as a quality 60 JPEG`)
}

async function underCap(original: Buffer, file: { name: string; data: Buffer }) {
  if (file.data.length <= MAX_DERIVED_BYTES) return file
  const [width, format] = file.name.split('.')
  const resized = sharp(original, { limitInputPixels: false })
    .autoOrient()
    .toColourspace('srgb')
    .resize({ width: Number(width) })
  for (const quality of [60, 50, 40, 30]) {
    const data = await (
      format === 'avif' ? resized.clone().avif({ quality }) : resized.clone().webp({ quality })
    ).toBuffer()
    if (data.length <= MAX_DERIVED_BYTES) {
      recompressed.push(`${file.name} at quality ${String(quality)}`)
      return { ...file, data }
    }
  }
  throw new Error(`${file.name} stays over ${String(MAX_DERIVED_BYTES)} bytes at quality 30`)
}

const recompressed: string[] = []
const overCap = (folder: string) =>
  readdirSync(folder).some((name) => statSync(join(folder, name)).size > MAX_DERIVED_BYTES)

async function prepare(photo: Downloaded) {
  const id = photoId(photo)
  const folder = join(upload, 'derived', id)
  const stored = join(upload, 'originals', id)
  if (
    existsSync(join(folder, 'meta.json')) &&
    !overCap(folder) &&
    existsSync(stored) &&
    statSync(stored).size <= MAX_PHOTO_BYTES
  )
    return
  let original: Buffer = readFileSync(join(CACHE, photo.sha256))
  const size = fitted(photo)
  if (size.width !== photo.width) {
    original = await sharp(original, { limitInputPixels: false })
      .autoOrient()
      .resize(size)
      .jpeg({ quality: 95 })
      .toBuffer()
  }
  original = await underLimit(id, original)
  const output = await render(original)
  const meta = output.meta
  const files = await Promise.all(output.files.map((file) => underCap(original, file)))
  const expected = photoWidths(meta).length * 2
  if (meta.width !== size.width || meta.height !== size.height || files.length !== expected)
    throw new Error(`Photo ${id} rendered ${String(files.length)} of ${String(expected)} sizes`)
  mkdirSync(folder, { recursive: true })
  mkdirSync(join(upload, 'originals'), { recursive: true })
  writeFileSync(join(upload, 'originals', id), original)
  for (const file of files) writeFileSync(join(folder, file.name), file.data)
  writeFileSync(join(folder, 'meta.json'), JSON.stringify({ ...meta, source: sha256(original) }))
  rendered++
}

const wantedIds = new Set(merged.photos.map(photoId))
for (const folder of ['derived', 'originals']) {
  if (!existsSync(join(upload, folder))) continue
  for (const id of readdirSync(join(upload, folder)))
    if (!wantedIds.has(id)) rmSync(join(upload, folder, id), { recursive: true })
}

const queue = [...merged.photos]
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await prepare(next)
  }),
)
writeFileSync(shrunkRecord, `${JSON.stringify(Object.fromEntries(shrunk), null, 1)}\n`)

if (values.report) {
  writeFileSync(
    values.report,
    report(
      merged,
      sources,
      table,
      text,
      values.site ?? '',
      [...shrunk].filter(([id]) => wantedIds.has(id)),
    ),
  )
}

for (const line of recompressed) console.log(`re-encoded under the cap: ${line}`)
console.log(
  `${String(Object.keys(merged.files).length)} content files, ${String(merged.photos.length)} photos (${String(rendered)} rendered now, in ${upload})`,
)
