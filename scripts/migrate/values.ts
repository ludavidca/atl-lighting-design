import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { render } from '../../functions/src/photos/resize.ts'
import { restoreSource, SOURCE } from './sources.ts'

restoreSource()
const FOLDER = join(SOURCE, 'v1/HomePage')
const OUT = 'app/assets/images/values'
const NUMBER = String.raw`(-?[\d.]+)`

function visibleBox(svg: string) {
  const transform = new RegExp(`matrix\\(${NUMBER} 0 0 ${NUMBER} ${NUMBER} ${NUMBER}\\)`).exec(svg)
  if (!transform) throw new Error('No pattern transform found')
  const [scaleX, scaleY, shiftX, shiftY] = transform.slice(1, 5).map(Number) as [
    number,
    number,
    number,
    number,
  ]
  return {
    left: Math.round(-shiftX / scaleX),
    top: Math.round(-shiftY / scaleY),
    width: Math.round(1 / scaleX),
    height: Math.round(1 / scaleY),
  }
}

rmSync(OUT, { recursive: true, force: true })
for (const file of readdirSync(FOLDER).filter((name) => name.endsWith('.svg'))) {
  const svg = readFileSync(join(FOLDER, file), 'utf8')
  const data = /data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/.exec(svg)?.[1]
  if (!data) throw new Error(`${file} has no embedded JPEG`)
  const cropped = await sharp(Buffer.from(data, 'base64')).extract(visibleBox(svg)).toBuffer()
  const { files } = await render(cropped)
  const folder = join(OUT, basename(file, '.svg'))
  mkdirSync(folder, { recursive: true })
  for (const { name, data: bytes } of files) writeFileSync(join(folder, name), bytes)
  console.log(
    `${folder}: ${files.map(({ name, data: bytes }) => `${name} ${String(Math.round(bytes.length / 1024))} KB`).join(', ')}`,
  )
}
