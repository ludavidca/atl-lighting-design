import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import {
  FIREBASE_CONFIG,
  QUERY_TABLE,
  RESERVED_SLUGS,
  builtPages,
  loadRedirectFiles,
} from './redirect-files.ts'
import { reservedSlugs, withFallbacks, withRedirects } from './lib/redirects.ts'

const { values } = parseArgs({ options: { built: { type: 'boolean', default: false } } })
const { plan: wanted, config } = loadRedirectFiles()
const { plan, missing } = values.built
  ? withFallbacks(wanted, builtPages('.output/public'))
  : { plan: wanted, missing: [] }
for (const to of missing) console.warn(`${to} was not built; its old addresses lead to the list`)

const written = {
  [FIREBASE_CONFIG]: withRedirects(config, plan),
  [QUERY_TABLE]: plan.queries,
  [RESERVED_SLUGS]: reservedSlugs(wanted),
}
for (const [path, data] of Object.entries(written)) writeFileSync(path, JSON.stringify(data))
execFileSync('npx', ['prettier', '--write', ...Object.keys(written)], { stdio: 'inherit' })
console.log(
  `${plan.redirects.length} redirects and ${Object.keys(plan.queries).length} query-string addresses written.`,
)
