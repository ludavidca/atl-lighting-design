import type { Image, Text } from '../../../../shared/schema/content'
import { alike } from './draft'

type Side = 'en' | 'cn'

export type Difference =
  | { kind: 'text'; field: string; side?: Side; before: string; after: string }
  | { kind: 'date'; field: string; before: string; after: string }
  | { kind: 'switch'; field: string; on: boolean }
  | { kind: 'photos'; field: string; added: Image[]; removed: Image[] }
  | { kind: 'photo'; field: string; before?: Image; after?: Image }
  | { kind: 'cropped'; field: string; before: Image; after: Image }
  | { kind: 'reordered'; field: string }
  | {
      kind: 'item'
      field: string
      change: 'added' | 'removed'
      name?: Text | string
      photos: Image[]
    }

const SKIPPED = new Set(['id', 'slug', 'machineTranslated', 'source'])
const SIDES: readonly string[] = ['en', 'cn']

type Json = Record<string, unknown>
const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const isImage = (value: unknown): value is Image =>
  isRecord(value) && typeof value.id === 'string' && typeof value.width === 'number'

const isText = (value: unknown): value is Text =>
  isRecord(value) && typeof value.en === 'string' && typeof value.cn === 'string'

function photosIn(value: unknown): Image[] {
  if (isImage(value)) return [value]
  if (Array.isArray(value)) return value.flatMap(photosIn)
  if (isRecord(value)) return Object.values(value).flatMap(photosIn)
  return []
}

const uniqueById = (photos: Image[]) =>
  photos.filter((photo, index) => photos.findIndex((p) => p.id === photo.id) === index)

function nameOf(value: unknown): Text | string | undefined {
  if (typeof value === 'string' || isText(value)) return value
  if (!isRecord(value)) return undefined
  const named = [value.title, value.name, value.text].find(isText)
  return named
}

function identity(value: unknown): string | undefined {
  if (isImage(value)) return value.id
  if (!isRecord(value)) return undefined
  if (typeof value.id === 'string') return value.id
  return isImage(value.image) ? value.image.id : undefined
}

const shape = (value: unknown) =>
  isRecord(value)
    ? `${typeof value.type === 'string' ? value.type : ''}${String(isImage(value))}`
    : typeof value

const join = (path: string, key: string | number) => (path ? `${path}.${String(key)}` : String(key))

function split(path: string): { field: string; side?: Side } {
  const parts = path.split('.')
  const side = parts.find((part) => SIDES.includes(part)) as Side | undefined
  const field = parts.filter((part) => !SIDES.includes(part)).join('.')
  return side ? { field, side } : { field }
}

const scalar = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : ''

function pairs(before: unknown[], after: unknown[]): [number | undefined, number | undefined][] {
  const keys = [...before, ...after].map(identity)
  if (keys.every((key) => key !== undefined)) return keyedPairs(before, after)
  const lengths = before.map(() => after.map(() => 0))
  const at = (i: number, j: number) => lengths[i]?.[j] ?? 0
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--) {
      const row = lengths[i]
      if (row)
        row[j] = alike(before[i], after[j])
          ? at(i + 1, j + 1) + 1
          : Math.max(at(i + 1, j), at(i, j + 1))
    }
  const out: [number | undefined, number | undefined][] = []
  const gapBefore: number[] = []
  const gapAfter: number[] = []
  const flush = () => {
    while (gapBefore.length || gapAfter.length) {
      const b = gapBefore.shift()
      const a = gapAfter.shift()
      const paired = b !== undefined && a !== undefined && shape(before[b]) === shape(after[a])
      if (paired) out.push([b, a])
      else {
        if (b !== undefined) out.push([b, undefined])
        if (a !== undefined) out.push([undefined, a])
      }
    }
  }
  let i = 0
  let j = 0
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && alike(before[i], after[j])) {
      flush()
      i++
      j++
    } else if (j >= after.length || (i < before.length && at(i + 1, j) >= at(i, j + 1)))
      gapBefore.push(i++)
    else gapAfter.push(j++)
  }
  flush()
  return out
}

function keyedPairs(
  before: unknown[],
  after: unknown[],
): [number | undefined, number | undefined][] {
  const where = new Map(after.map((item, index) => [identity(item), index]))
  const kept = new Set(before.map(identity))
  return [
    ...before.map((item, index): [number, number | undefined] => [
      index,
      where.get(identity(item)),
    ]),
    ...after.flatMap((item, index): [undefined, number][] =>
      kept.has(identity(item)) ? [] : [[undefined, index]],
    ),
  ]
}

function compareList(path: string, before: unknown[], after: unknown[]): Difference[] {
  const matched = pairs(before, after)
  const common = matched.flatMap(([b, a]) => (b !== undefined && a !== undefined ? [a] : []))
  const photoList = [...before, ...after].every(isImage)
  const left = matched.flatMap(([b, a]) => (b !== undefined && a === undefined ? [before[b]] : []))
  const right = matched.flatMap(([b, a]) => (b === undefined && a !== undefined ? [after[a]] : []))
  const moved = left.filter((item) => right.some((other) => alike(item, other)))
  const gone = left.filter((item) => !moved.includes(item))
  const come = right.filter((item) => !moved.some((other) => alike(item, other)))
  const reordered =
    moved.length > 0 || common.some((index, at) => at > 0 && index < (common[at - 1] ?? 0))
  const inner = matched.flatMap(([b, a]) =>
    b !== undefined && a !== undefined ? compare(join(path, a), before[b], after[a]) : [],
  )
  const listed: Difference[] = photoList
    ? come.length || gone.length
      ? [
          {
            kind: 'photos',
            field: split(path).field,
            added: come as Image[],
            removed: gone as Image[],
          },
        ]
      : []
    : [
        ...gone.map((item) => itemChange(path, 'removed', item)),
        ...come.map((item) => itemChange(path, 'added', item)),
      ]
  return [
    ...listed,
    ...inner,
    ...(reordered ? [{ kind: 'reordered', field: split(path).field } as const] : []),
  ]
}

const itemChange = (path: string, change: 'added' | 'removed', item: unknown): Difference => {
  const name = nameOf(item)
  const photos = uniqueById(photosIn(item))
  return name === undefined
    ? { kind: 'item', field: split(path).field, change, photos }
    : { kind: 'item', field: split(path).field, change, name, photos }
}

function compareImage(path: string, before: unknown, after: unknown): Difference[] {
  const field = split(path).field
  if (isImage(before) && isImage(after) && before.id === after.id)
    return [{ kind: 'cropped', field, before, after }]
  return [
    {
      kind: 'photo',
      field,
      ...(isImage(before) ? { before } : {}),
      ...(isImage(after) ? { after } : {}),
    },
  ]
}

function compare(path: string, before: unknown, after: unknown): Difference[] {
  if (alike(before, after)) return []
  if (isImage(before) || isImage(after)) return compareImage(path, before, after)
  if (Array.isArray(before) || Array.isArray(after))
    return compareList(path, Array.isArray(before) ? before : [], Array.isArray(after) ? after : [])
  if (isRecord(before) || isRecord(after)) {
    const from = isRecord(before) ? before : {}
    const to = isRecord(after) ? after : {}
    const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])]
    return keys
      .filter((key) => !SKIPPED.has(key))
      .flatMap((key) => compare(join(path, key), from[key], to[key]))
  }
  if (typeof before === 'boolean' || typeof after === 'boolean')
    return [{ kind: 'switch', field: path, on: after === true }]
  if (path.split('.').at(-1) === 'date')
    return [{ kind: 'date', field: path, before: scalar(before), after: scalar(after) }]
  return [{ kind: 'text', ...split(path), before: scalar(before), after: scalar(after) }]
}

function withoutRepeatedCrops(found: Difference[]): Difference[] {
  const seen = new Set<string>()
  return found.filter((item) => {
    if (item.kind !== 'cropped') return true
    const key = JSON.stringify(item.after)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function fileDiff(path: string, before: unknown, after: unknown): Difference[] {
  if (before === null || after === null) {
    const item = after ?? before
    return item === null ? [] : [itemChange('', after === null ? 'removed' : 'added', item)]
  }
  if (path === 'order.json') return alike(before, after) ? [] : [{ kind: 'reordered', field: '' }]
  return withoutRepeatedCrops(compare('', before, after))
}
