import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { z } from 'zod'

const PAGES = ['/', '/cn', '/projects/bodu-new-vision', '/cn/projects/bodu-new-vision']
const BUDGET = { performance: 85, lcp: 2500 }
const port = Number(process.env.LIGHTHOUSE_PORT ?? 4174)
const out = 'lighthouse'

const Result = z.object({
  categories: z.object({ performance: z.object({ score: z.number().nullable() }) }),
  audits: z.object({
    'first-contentful-paint': z.object({ numericValue: z.number().optional() }),
    'largest-contentful-paint': z.object({ numericValue: z.number().optional() }),
  }),
})

const server = spawn('node_modules/.bin/sirv', ['.output/public', '--port', String(port)], {
  stdio: 'ignore',
})
await new Promise((resolve) => setTimeout(resolve, 1500))
mkdirSync(out, { recursive: true })

const seconds = (ms: number | undefined) =>
  ms === undefined ? 'no paint' : `${(ms / 1000).toFixed(1)} s`
const rows = ['| Page | Performance | FCP | LCP |', '|---|---|---|---|']
const warnings: string[] = []

for (const path of PAGES) {
  const name = path === '/' ? 'home' : path.slice(1).replaceAll('/', '_')
  const run = spawnSync(
    'npx',
    [
      '--yes',
      'lighthouse@12.8.2',
      `http://localhost:${port}${path}`,
      '--only-categories=performance',
      '--output=json',
      '--output=html',
      `--output-path=${out}/${name}`,
      '--chrome-flags=--headless=new --no-sandbox',
      '--quiet',
    ],
    { stdio: 'inherit', env: { ...process.env, CHROME_PATH: chromium.executablePath() } },
  )
  const parsed =
    run.status === 0
      ? Result.safeParse(JSON.parse(readFileSync(`${out}/${name}.report.json`, 'utf8')))
      : null
  if (!parsed?.success) {
    rows.push(`| ${path} | failed to run | | |`)
    warnings.push(`${path}: Lighthouse did not finish`)
    continue
  }
  const score = Math.round((parsed.data.categories.performance.score ?? 0) * 100)
  const fcp = parsed.data.audits['first-contentful-paint'].numericValue
  const lcp = parsed.data.audits['largest-contentful-paint'].numericValue
  rows.push(`| ${path} | ${score} | ${seconds(fcp)} | ${seconds(lcp)} |`)
  if (fcp === undefined) warnings.push(`${path}: no first paint`)
  if (score < BUDGET.performance)
    warnings.push(`${path}: performance ${score} < ${BUDGET.performance}`)
  if (lcp === undefined || lcp > BUDGET.lcp) warnings.push(`${path}: LCP ${seconds(lcp)} > 2.5 s`)
}

server.kill()
const table = rows.join('\n')
console.log(table)
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Lighthouse (phone, throttled)\n\n${table}\n`)
}
for (const warning of warnings) console.log(`::warning title=Lighthouse budget::${warning}`)
