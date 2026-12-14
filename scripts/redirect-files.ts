import { existsSync, readFileSync } from 'node:fs'
import type { QueryTable } from '../functions/src/redirects/find.ts'
import { planRedirects, type HostingConfig, type OldAddress } from './lib/redirects.ts'

const OLD_ADDRESSES = 'scripts/migrate/redirects.json'
export const FIREBASE_CONFIG = 'firebase.json'
export const QUERY_TABLE = 'functions/src/redirects/table.json'

const read = <T>(path: string, fallback: T): T =>
  existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback

export const loadRedirectFiles = () => ({
  plan: planRedirects(read<OldAddress[]>(OLD_ADDRESSES, [])),
  config: read<HostingConfig>(FIREBASE_CONFIG, { hosting: {} }),
  table: read<QueryTable>(QUERY_TABLE, {}),
})
