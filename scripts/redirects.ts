import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { FIREBASE_CONFIG, QUERY_TABLE, loadRedirectFiles } from './redirect-files.ts'
import { withRedirects } from './lib/redirects.ts'

const { plan, config } = loadRedirectFiles()
writeFileSync(FIREBASE_CONFIG, JSON.stringify(withRedirects(config, plan)))
writeFileSync(QUERY_TABLE, JSON.stringify(plan.queries))
execFileSync('npx', ['prettier', '--write', FIREBASE_CONFIG, QUERY_TABLE], { stdio: 'inherit' })
console.log(
  `${plan.redirects.length} redirects and ${Object.keys(plan.queries).length} query-string addresses written.`,
)
