import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { CACHE } from './cache.ts'
import { best, candidates, detail, dimensions, fingerprint, type PhotoSource } from './photos.ts'
import { pages, readJson, type Failure, type Photo } from './schema.ts'
import { readSources, SOURCE } from './sources.ts'

const SITE_CHROME = /20230427165138_61630|20230404112738_45752/
const PICTURE = /\.(jpe?g|png|tiff?)$/i

const drive = process.argv[2]
if (!drive) {
  console.error('Usage: node scripts/migrate/fetch.ts <folder with the Drive copy>')
  process.exit(1)
}

const sources = readSources()
const pagesFile = readJson('scripts/migrate/pages.json', pages)
const known = new Map(sources.photos.map((photo) => [photo.url, photo]))
mkdirSync(CACHE, { recursive: true })

const cached = (sha256: string) => join(CACHE, sha256)

const failed = new Map<string, Failure>()

const embedded = (data: Buffer) => {
  if (!data.subarray(0, 200).toString('utf8').includes('<svg')) return data
  const picture = /data:image\/(?:png|jpe?g);base64,([A-Za-z0-9+/=]+)/.exec(data.toString('utf8'))
  return picture ? Buffer.from(picture[1], 'base64') : data
}

type Download = { kind: 'ok'; data: Buffer } | Failure

async function download(url: string): Promise<Download> {
  if (url.startsWith('drive:'))
    return { kind: 'ok', data: readFileSync(join(drive, url.slice('drive:'.length))) }
  let reason = ''
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url.replace(/[^\x21-\x7e]/g, encodeURIComponent), {
        signal: AbortSignal.timeout(120_000),
      })
      if (response.ok)
        return { kind: 'ok', data: embedded(Buffer.from(await response.arrayBuffer())) }
      if (response.status === 404) return { url, kind: 'gone', reason: 'HTTP 404' }
      reason = `HTTP ${String(response.status)}`
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error)
    }
  }
  return { url, kind: 'failed', reason }
}

async function bytes(url: string): Promise<Buffer | undefined> {
  const result = await download(url)
  if (result.kind === 'ok') {
    failed.delete(url)
    return result.data
  }
  failed.set(url, result)
  console.warn(`${result.kind}  ${url}  ${result.reason}`)
  return undefined
}

async function keep(url: string, source: PhotoSource): Promise<Photo | undefined> {
  const previous = known.get(url)
  if (previous?.sha256 && existsSync(cached(previous.sha256))) {
    if (previous.detail) return previous
    const filled = { ...previous, detail: await detail(readFileSync(cached(previous.sha256))) }
    known.set(url, filled)
    return filled
  }
  const data = await bytes(url)
  if (!data) return undefined
  const sha256 = createHash('sha256').update(data).digest('hex')
  writeFileSync(cached(sha256), data)
  const photo = {
    url,
    source,
    ...(await dimensions(data)),
    fingerprint: await fingerprint(data),
    sha256,
    detail: await detail(data),
  }
  known.set(url, photo)
  return photo
}

async function sample(url: string, thumb: string, width: number, height: number) {
  const previous = known.get(url)
  if (previous) return previous
  const data = await bytes(thumb)
  if (!data) return undefined
  const photo: Photo = {
    url,
    source: 'wordpress',
    width,
    height,
    fingerprint: await fingerprint(data),
  }
  known.set(url, photo)
  return photo
}

const wanted: [string, PhotoSource][] = [
  ...sources.v1.projects.flatMap(({ images }) => images),
  ...sources.v1.news.flatMap(({ images }) => images),
  ...sources.v1.awards.map(({ image }) => image),
  ...[pagesFile.slides, pagesFile.designerPhoto, Object.values(pagesFile.officePhotos)].flat(),
].map((url) => [url, 'v1'])
for (const project of sources.cn.projects)
  wanted.push(...project.images.map((url): [string, PhotoSource] => [url, 'cn-site']))
for (const news of sources.cn.news) if (news.cover) wanted.push([news.cover, 'cn-site'])
for (const honor of sources.cn.honors)
  wanted.push(...honor.images.map((url): [string, PhotoSource] => [url, 'cn-site']))
const files = readdirSync(drive, { recursive: true, encoding: 'utf8' }).filter((name) =>
  PICTURE.test(name),
)
for (const name of files.sort())
  wanted.push([`drive:${relative(drive, join(drive, name))}`, 'drive'])

const save = () => {
  const manifest = [...known.values()].sort((a, b) => (a.url < b.url ? -1 : 1))
  writeFileSync(join(SOURCE, 'photos.json'), `${JSON.stringify(manifest, null, 1)}\n`)
  const failures = [...failed.values()].sort((a, b) => (a.url < b.url ? -1 : 1))
  writeFileSync(join(SOURCE, 'failures.json'), `${JSON.stringify(failures, null, 1)}\n`)
  return manifest
}

async function pool<T>(items: T[], work: (item: T) => Promise<unknown>) {
  const queue = [...items]
  let done = 0
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        await work(next)
        if (++done % 50 === 0) {
          save()
          console.log(`${String(done)} of ${String(items.length)}`)
        }
      }
    }),
  )
}

await pool(
  wanted.filter(([url]) => !SITE_CHROME.test(url)),
  ([url, source]) => keep(url, source),
)

await pool(
  sources.wordpress.flatMap(({ url, thumb, width, height }) =>
    thumb && width && height && PICTURE.test(url) ? [{ url, thumb, width, height }] : [],
  ),
  (media) => sample(media.url, media.thumb, media.width, media.height),
)

const all = [...known.values()]
const winners = new Map<string, Photo>()
for (const photo of all.filter((p) => p.source === 'v1' || p.source === 'cn-site')) {
  const winner = best(candidates(photo, all))
  if (winner.source === 'wordpress' && !winner.sha256) winners.set(winner.url, winner)
}
await pool([...winners.values()], async (winner) => {
  known.delete(winner.url)
  if (!(await keep(winner.url, 'wordpress'))) known.set(winner.url, winner)
})

const manifest = save()
console.log(
  `${String(manifest.length)} photos listed, ${String(manifest.filter((p) => p.sha256).length)} downloaded, ${String(failed.size)} not downloaded (source/failures.json)`,
)
