import { readFileSync, readdirSync } from 'node:fs'
import type { QueryTable } from '../functions/src/redirects/find.ts'
import { RESERVED_SLUGS } from '../shared/schema/reservedSlugs.ts'
import { oldAddresses, planRedirects, type HostingConfig } from './lib/redirects.ts'
import { pageRoute } from './lib/seo-checks.ts'

export const FIREBASE_CONFIG = 'firebase.json'
export const QUERY_TABLE = 'functions/src/redirects/table.json'
export const RESERVED_SLUGS_FILE = 'shared/schema/reservedSlugs.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))

export const loadRedirectFiles = () => ({
  plan: planRedirects(oldAddresses.parse(read('scripts/migrate/redirects.json'))),
  config: read(FIREBASE_CONFIG) as HostingConfig,
  table: read(QUERY_TABLE) as QueryTable,
  reserved: RESERVED_SLUGS,
})

export const contentPages = () =>
  new Set(
    ['projects', 'news'].flatMap((folder) =>
      readdirSync(`content/${folder}`)
        .filter((name) => name.endsWith('.json'))
        .flatMap((name) => ['', '/cn'].map((locale) => `${locale}/${folder}/${name.slice(0, -5)}`)),
    ),
  )

export const builtPages = (output: string) =>
  new Set(
    readdirSync(output, { recursive: true, encoding: 'utf8' }).flatMap(
      (name) => pageRoute(name.replaceAll('\\', '/')) ?? [],
    ),
  )
