import { spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'
import { afterAll, beforeAll, expect, it } from 'vitest'

const repo = fileURLToPath(new URL('..', import.meta.url))
const LINKED = ['node_modules', 'functions/node_modules']
const SKIPPED = ['.git', '.claude', '.output', 'coverage', 'test-results', 'playwright-report']

const PAGE = 'app/pages/sample.vue'
const COMPONENT = 'app/components/news/Sample.vue'
const EDITOR_COMPONENT = 'layers/admin/app/components/Sample.vue'
const COMPOSABLE = 'app/composables/useSample.ts'
const EDITOR_CODE = 'layers/admin/app/sample.ts'
const FUNCTION = 'functions/src/editor/sample.ts'

const template = (markup: string) => `<template>\n  ${markup}\n</template>\n`
const script = (code: string) =>
  `<script setup lang="ts">\n${code}\n</script>\n\n<template>\n  <p>{{ data }}</p>\n</template>\n`
const floating = 'const save = () => Promise.resolve(1)\n\nexport function run() {\n  save()\n}\n'
const editorImport = (from: string) =>
  `import Page from '${from}/app/pages/admin/index.vue'\nexport { Page }\n`

type Sample = [file: string, code: string]

const LINT: { id: string; rule: string; fails: Sample[]; passes: Sample[] }[] = [
  {
    id: 'T001-4 visible text',
    rule: 'vue/no-bare-strings-in-template',
    fails: [[PAGE, template('<h1>Hello</h1>')]],
    passes: [[PAGE, template("<h1>{{ $t('site.name') }}</h1>")]],
  },
  {
    id: 'T001-4 visible text in an expression',
    rule: 'local/no-text-in-expressions',
    fails: [[PAGE, template("<h1>{{ ok ? 'Yes' : 'No' }}</h1>")]],
    passes: [[PAGE, template("<h1>{{ $t(ok ? 'site.yes' : 'site.no') }}</h1>")]],
  },
  {
    id: 'T001-5 editor layer',
    rule: 'no-restricted-imports',
    fails: [
      [COMPOSABLE, editorImport('../../layers/admin')],
      [COMPOSABLE, editorImport('#layers/admin')],
    ],
    passes: [[EDITOR_CODE, editorImport('..')]],
  },
  {
    id: 'suppressions',
    rule: '@typescript-eslint/no-explicit-any',
    fails: [[COMPOSABLE, '// eslint-disable-next-line\nexport const a: any = 1\n']],
    passes: [],
  },
  {
    id: 'T018-1 floating promise',
    rule: '@typescript-eslint/no-floating-promises',
    fails: [
      [FUNCTION, floating],
      [COMPOSABLE, floating],
    ],
    passes: [],
  },
  {
    id: 'T018-3 loading in a component',
    rule: 'no-restricted-globals',
    fails: [
      [COMPONENT, script("const data = await $fetch('/api/news')")],
      [EDITOR_COMPONENT, script("const data = localStorage.getItem('news')")],
    ],
    passes: [
      [
        COMPOSABLE,
        "export const useNews = () => $fetch('/api/news')\nexport const useSaved = () => localStorage.getItem('news')\n",
      ],
    ],
  },
  {
    id: 'T018-3 Firebase in a component',
    rule: 'no-restricted-imports',
    fails: [
      [EDITOR_COMPONENT, script("import { getAuth } from 'firebase/auth'\nconst data = getAuth()")],
    ],
    passes: [],
  },
  {
    id: 'v-html',
    rule: 'vue/no-v-html',
    fails: [[PAGE, template('<div v-html="body" />')]],
    passes: [],
  },
  {
    id: 'innerHTML assignment',
    rule: 'no-restricted-syntax',
    fails: [
      [
        COMPOSABLE,
        'export const show = (el: HTMLElement, text: string) => {\n  el.innerHTML = text\n}\n',
      ],
    ],
    passes: [],
  },
]

let copy: string
let eslint: ESLint

function write(files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(copy, path)), { recursive: true })
    writeFileSync(join(copy, path), text)
  }
}

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { cwd: copy, encoding: 'utf8' })
  return { status: result.status, output: result.stdout + result.stderr }
}

beforeAll(() => {
  copy = mkdtempSync(join(realpathSync(tmpdir()), 'atl-lint-'))
  const skipped = new Set([...SKIPPED, ...LINKED])
  cpSync(repo, copy, { recursive: true, filter: (source) => !skipped.has(relative(repo, source)) })
  for (const path of LINKED) symlinkSync(join(repo, path), join(copy, path))
  const files = LINT.flatMap(({ fails, passes }) => [...fails, ...passes]).map(([file]) => file)
  write(
    Object.fromEntries(
      files.map((file) => [file, file.endsWith('.vue') ? template('<p />') : 'export {}\n']),
    ),
  )
  eslint = new ESLint({ cwd: copy })
})

afterAll(() => {
  rmSync(copy, { recursive: true, force: true })
})

it.each(LINT)('$id: $rule', async ({ rule, fails, passes }) => {
  const rules = async ([file, code]: Sample) => {
    const [result] = await eslint.lintText(code, { filePath: join(copy, file) })
    return result.messages.map((message) => message.ruleId ?? message.message)
  }
  for (const sample of fails) expect(await rules(sample), sample[1]).toContain(rule)
  for (const sample of passes) expect(await rules(sample), sample[1]).toEqual([])
})

it('T018-2 knip fails on an unused file, export and dependency', () => {
  const manifest = JSON.parse(readFileSync(join(copy, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>
  }
  manifest.dependencies['left-pad'] = '1.3.0'
  write({
    'shared/schema/orphan.ts': 'export const orphan = 1\n',
    'shared/schema/locales.ts': `${readFileSync(join(copy, 'shared/schema/locales.ts'), 'utf8')}export const UNUSED = 1\n`,
    'package.json': JSON.stringify(manifest),
  })

  const { status, output } = run(process.execPath, [join(repo, 'node_modules/knip/bin/knip.js')])

  expect(status).not.toBe(0)
  expect(output).toContain('shared/schema/orphan.ts')
  expect(output).toMatch(/UNUSED\s+shared\/schema\/locales\.ts/)
  expect(output).toMatch(/left-pad\s+package\.json/)
})

it('npm test fails a logic file below 90% coverage, but not a component', () => {
  const untested = 'export const half = (n: number) => (n > 0 ? n / 2 : 0)\n'
  const logic = [
    'shared',
    'functions/src',
    'app/composables',
    'layers/admin/app/composables',
    'scripts/lib',
    'build',
  ].map((folder) => `${folder}/untested.ts`)
  write(
    Object.fromEntries([...logic, 'app/components/untested.ts'].map((file) => [file, untested])),
  )

  const { status, output } = run('npm', ['test', '--', 'shared/schema/photos.test.ts'])

  expect(status).not.toBe(0)
  const failing = [...output.matchAll(/does not meet .* for (\S+)/g)].map((match) => match[1])
  expect(failing).toEqual(expect.arrayContaining(logic))
  expect(failing.filter((file) => file.startsWith('app/components/'))).toEqual([])
})
