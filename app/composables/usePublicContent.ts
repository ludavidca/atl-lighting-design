import type { z } from 'zod'
import type * as Rules from '../../shared/schema/content'

const EDITOR_FIELDS = ['machineTranslated', 'source'] as const
type EditorField = (typeof EDITOR_FIELDS)[number]

export type Public<T> = T extends (infer U)[]
  ? Public<U>[]
  : T extends object
    ? { [K in keyof T as Exclude<K, EditorField>]: Public<T[K]> }
    : T

const FILES = {
  categories: 'categories',
  order: 'order',
  awards: 'awards',
  offices: 'offices',
  'pages/home': 'home',
  'pages/contact': 'contact',
  'pages/site': 'site',
} as const
type Rule<K extends FileName> = (typeof Rules)[(typeof FILES)[K]]

type FileName = keyof typeof FILES
type Loader = () => Promise<unknown>
export type Folder = '' | 'pages' | 'projects' | 'news'
export type ContentFiles = Partial<Record<Folder, Record<string, Loader>>>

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
    .map((value) => rule.parse(value))
    .filter((record) => !record.hidden)
    .map(publicRecord)
}

export type Schemas = () => Promise<typeof Rules>

export function publicContent(content: ContentFiles, rules: Schemas) {
  async function listed<S extends z.ZodType<{ hidden: boolean }>>(
    name: Folder,
    rule: (schemas: typeof Rules) => S,
  ) {
    const loads = Object.values(content[name] ?? {})
    if (!loads.length) return []
    const values = await Promise.all(loads.map((load) => load()))
    return publicFolder(values, rule(await rules()))
  }
  return {
    async file<K extends FileName>(name: K): Promise<Public<z.infer<Rule<K>>> | undefined> {
      const [where, base] = name.includes('/') ? name.split('/') : ['', name]
      const load = Object.entries(content[where as Folder] ?? {}).find(([path]) =>
        path.endsWith(`/${base}.json`),
      )?.[1]
      if (!load) return undefined
      const rule = (await rules())[FILES[name]] as Rule<K>
      return publicRecord(rule.parse(await load()) as z.infer<Rule<K>>)
    },
    projects: () => listed('projects', (schemas) => schemas.project),
    news: () => listed('news', (schemas) => schemas.news),
  }
}
