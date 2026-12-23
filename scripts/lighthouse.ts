import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { z } from 'zod'

const PAGES = ['/', '/cn', '/projects/bodu-new-vision', '/cn/projects/bodu-new-vision']
const BUDGET = { performance: 85, accessibility: 95, seo: 95, lcp: 2500 }
const port = Number(process.env.LIGHTHOUSE_PORT ?? 4174)
const out = 'lighthouse'

const Score = z.object({ score: z.number().nullable() })
const Result = z.object({
  categories: z.object({
    performance: Score,
    accessibility: Score,
    seo: Score,
  }),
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
const rows = [
  '| Page | Performance | Accessibility | SEO | FCP | LCP |',
  '|---|---|---|---|---|---|',
]
const warnings: string[] = []
const failed: string[] = []

for (const path of PAGES) {
  const name = path === '/' ? 'home' : path.slice(1).replaceAll('/', '_')
  const run = spawnSync(
    'node_modules/.bin/lighthouse',
    [
      `http://localhost:${port}${path}`,
      '--only-categories=performance,accessibility,seo',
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
    rows.push(`| ${path} | did not run | | | | |`)
    failed.push(path)
    continue
  }
  const { categories, audits } = parsed.data
  const percent = (category: { score: number | null }) => Math.round((category.score ?? 0) * 100)
  const scores = {
    performance: percent(categories.performance),
    accessibility: percent(categories.accessibility),
    seo: percent(categories.seo),
  }
  const fcp = audits['first-contentful-paint'].numericValue
  const lcp = audits['largest-contentful-paint'].numericValue
  rows.push(
    `| ${path} | ${scores.performance} | ${scores.accessibility} | ${scores.seo} | ${seconds(fcp)} | ${seconds(lcp)} |`,
  )
  if (fcp === undefined) warnings.push(`${path}: no first paint`)
  for (const key of ['performance', 'accessibility', 'seo'] as const) {
    if (scores[key] < BUDGET[key]) warnings.push(`${path}: ${key} ${scores[key]} < ${BUDGET[key]}`)
  }
  if (lcp === undefined || lcp > BUDGET.lcp) warnings.push(`${path}: LCP ${seconds(lcp)} > 2.5 s`)
}

server.kill()
const table = rows.join('\n')
console.log(table)
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## Lighthouse (phone, throttled, sample photos)\n\n${table}\n`,
  )
}
for (const warning of warnings) console.log(`::warning title=Lighthouse budget::${warning}`)
for (const path of failed) console.log(`::error title=Lighthouse::${path} did not run`)
if (failed.length > 0) process.exit(1)
