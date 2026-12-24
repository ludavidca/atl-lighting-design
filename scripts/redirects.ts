import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import {
  FIREBASE_CONFIG,
  QUERY_TABLE,
  RESERVED_SLUGS_FILE,
  builtPages,
  contentPages,
  loadRedirectFiles,
} from './redirect-files.ts'
import { reservedSlugs, unknownTargets, withFallbacks, withRedirects } from './lib/redirects.ts'

const { values } = parseArgs({ options: { built: { type: 'boolean', default: false } } })
const { plan: wanted, config, table } = loadRedirectFiles()
const unknown = unknownTargets(
  wanted,
  { redirects: config.hosting.redirects ?? [], queries: table },
  contentPages(),
)
if (unknown.length) {
  console.error(`No project or story has ever been at ${unknown.join(', ')}`)
  process.exit(1)
}
const { plan, missing } = values.built
  ? withFallbacks(wanted, builtPages('.output/public'))
  : { plan: wanted, missing: [] }
for (const to of missing) console.warn(`${to} was not built; its old addresses lead to the list`)

const written = {
  [FIREBASE_CONFIG]: JSON.stringify(withRedirects(config, plan)),
  [QUERY_TABLE]: JSON.stringify(plan.queries),
  [RESERVED_SLUGS_FILE]: `export const RESERVED_SLUGS = ${JSON.stringify(reservedSlugs(wanted))}`,
}
for (const [path, text] of Object.entries(written)) writeFileSync(path, text)
execFileSync('npx', ['prettier', '--write', ...Object.keys(written)], { stdio: 'inherit' })
console.log(
  `${plan.redirects.length} redirects and ${Object.keys(plan.queries).length} query-string addresses written.`,
)
