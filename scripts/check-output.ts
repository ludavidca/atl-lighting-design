import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import {
  findBlockedDomains,
  findBrokenLinks,
  findEditorFields,
  findOversizedImages,
  type OutputFile,
} from './lib/output-checks.ts'
import { builtPages, loadRedirectFiles } from './redirect-files.ts'
import {
  findRedirectProblems,
  reservedSlugs,
  withFallbacks,
  withRedirects,
} from './lib/redirects.ts'
import { findSeoProblems } from './lib/seo-checks.ts'

const output = '.output/public'
const report = 'node_modules/.cache/public-boundary/editor-files.json'

if (!existsSync(join(output, 'index.html')) || !existsSync(report)) {
  console.error('No build found. Run `npm run build` first.')
  process.exit(1)
}

const files: OutputFile[] = readdirSync(output, { recursive: true, encoding: 'utf8' })
  .map((name) => join(output, name))
  .filter((path) => statSync(path).isFile())
  .map((path) => ({
    path: relative(output, path).split(sep).join('/'),
    size: statSync(path).size,
    text: /\.(css|html|js|json|mjs|svg|txt|webmanifest|xml)$/.test(path)
      ? readFileSync(path, 'utf8')
      : undefined,
  }))

const editorFiles = new Set<string>(
  (JSON.parse(readFileSync(report, 'utf8')) as string[]).map((name) =>
    name.startsWith('_nuxt/') ? name : `_nuxt/${name}`,
  ),
)

const redirects = loadRedirectFiles()
const pages = builtPages(output)
const { plan, missing } = withFallbacks(redirects.plan, pages)
for (const to of missing) console.warn(`${to} was not built; its old addresses lead to the list`)
const redirectsWritten =
  JSON.stringify(withRedirects(redirects.config, redirects.plan)) ===
    JSON.stringify(redirects.config) &&
  JSON.stringify(redirects.plan.queries) === JSON.stringify(redirects.table) &&
  JSON.stringify(reservedSlugs(redirects.plan)) === JSON.stringify(redirects.reserved)

const problems = [
  ...findBlockedDomains(files, editorFiles),
  ...findBrokenLinks(files),
  ...findEditorFields(files, editorFiles),
  ...findOversizedImages(files),
  ...findSeoProblems(files),
  ...findRedirectProblems(plan, pages),
  ...(redirectsWritten ? [] : ['Redirects are out of date. Run `npm run redirects`.']),
]

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(
  `Checked ${files.length} built files: domains, links, image sizes, editor-only fields, search-engine tags and redirects are fine.`,
)
