import type { z } from 'zod'
import * as rules from '../../shared/schema/content'

const EDITOR_FIELDS = ['machineTranslated', 'source'] as const
type EditorField = (typeof EDITOR_FIELDS)[number]

export type Public<T> = T extends (infer U)[]
  ? Public<U>[]
  : T extends object
    ? { [K in Exclude<keyof T, EditorField>]: Public<T[K]> }
    : T

const FILES = {
  categories: rules.categories,
  order: rules.order,
  awards: rules.awards,
  offices: rules.offices,
  'pages/home': rules.home,
  'pages/contact': rules.contact,
  'pages/site': rules.site,
}

type FileName = keyof typeof FILES
type Loader = () => Promise<unknown>

export function publicRecord<T>(value: T): Public<T> {
  if (Array.isArray(value)) return value.map(publicRecord) as Public<T>
  if (value === null || typeof value !== 'object') return value as Public<T>
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !(EDITOR_FIELDS as readonly string[]).includes(key))
      .map(([key, item]) => [key, publicRecord(item)]),
  ) as Public<T>
}

export function publicFolder<S extends z.ZodType<{ hidden: boolean }>>(
  values: unknown[],
  rule: S,
): Public<z.infer<S>>[] {
  return values
    .map((value) => rule.parse(value) as z.infer<S>)
    .filter((record) => !record.hidden)
    .map(publicRecord)
}

const files: Record<string, Loader> = import.meta.server
  ? import.meta.glob('#content/**/*.json', { import: 'default' })
  : {}

const pathOf = (name: string) => new RegExp(`(^|/)${name}\\.json$`)

export async function contentFile<K extends FileName>(
  name: K,
): Promise<Public<z.infer<(typeof FILES)[K]>> | undefined> {
  const load = Object.entries(files).find(([path]) => pathOf(name).test(path))?.[1]
  if (!load) return undefined
  return publicRecord(FILES[name].parse(await load()) as z.infer<(typeof FILES)[K]>)
}

async function folder(name: string) {
  const inFolder = pathOf(`${name}/[^/]+`)
  return Promise.all(
    Object.entries(files)
      .filter(([path]) => inFolder.test(path))
      .map(([, load]) => load()),
  )
}

export async function contentProjects() {
  return publicFolder(await folder('projects'), rules.project)
}

export async function contentNews() {
  return publicFolder(await folder('news'), rules.news)
}
