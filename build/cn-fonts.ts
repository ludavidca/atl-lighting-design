import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { defineNuxtModule } from '@nuxt/kit'
import subsetFont from 'subset-font'
import { readContent } from '../scripts/lib/content-files.ts'
import { fontSlices, unicodeRange } from './font-characters.ts'

const require = createRequire(import.meta.url)

const FACES = [
  {
    family: 'Noto Serif SC',
    weight: 500,
    name: 'noto-serif-sc-500',
    source: require.resolve('@expo-google-fonts/noto-serif-sc/500Medium/NotoSerifSC_500Medium.ttf'),
  },
  {
    family: 'Noto Sans SC',
    weight: 400,
    name: 'noto-sans-sc-400',
    source: require.resolve('@expo-google-fonts/noto-sans-sc/400Regular/NotoSansSC_400Regular.ttf'),
  },
  {
    family: 'Noto Sans SC',
    weight: 500,
    name: 'noto-sans-sc-500',
    source: require.resolve('@expo-google-fonts/noto-sans-sc/500Medium/NotoSansSC_500Medium.ttf'),
  },
]

const SLICE = 160

const fontFace = ({ family, weight, name }: (typeof FACES)[number], slice: string, index: number) =>
  `@font-face{font-family:'${family}';font-style:normal;font-weight:${String(weight)};font-display:swap;src:url('./${name}-${String(index)}.woff2') format('woff2');unicode-range:${unicodeRange(slice)}}`

export default defineNuxtModule({
  meta: { name: 'cn-fonts' },
  async setup(_options, nuxt) {
    const root = nuxt.options.rootDir
    const content = readContent(nuxt.options.alias['#content'] ?? join(root, 'content'))
    if (content.kind === 'links') {
      throw new Error(`Content must not be a symbolic link: ${content.paths.join(', ')}`)
    }
    const styles = readdirSync(join(root, 'app'), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(vue|css)$/.test(file))
      .map((file) => readFileSync(join(root, 'app', file), 'utf8'))
    const slices = fontSlices(
      [readFileSync(join(root, 'i18n/locales/cn.json'), 'utf8')],
      Object.values(content.files),
      SLICE,
      styles,
    )

    const key = createHash('sha256')
      .update(slices.join('\n'))
      .update(FACES.map(({ source }) => source).join())
      .update(
        ['@expo-google-fonts/noto-sans-sc', '@expo-google-fonts/noto-serif-sc', 'subset-font']
          .map((name) => readFileSync(require.resolve(`${name}/package.json`), 'utf8'))
          .join(),
      )
      .digest('hex')
      .slice(0, 16)
    const cache = join(root, 'node_modules/.cache/cn-fonts')
    const dir = join(cache, key)
    nuxt.options.alias['#cn-fonts'] = dir
    if (existsSync(join(dir, 'faces.css'))) return

    rmSync(cache, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    const faces: string[] = []
    for (const face of FACES) {
      const font = readFileSync(face.source)
      for (const [index, slice] of slices.entries()) {
        const subset = await subsetFont(font, slice, { targetFormat: 'woff2' })
        writeFileSync(join(dir, `${face.name}-${String(index)}.woff2`), subset)
        faces.push(fontFace(face, slice, index))
      }
    }
    writeFileSync(join(dir, 'faces.css'), faces.join('\n'))
  },
})
