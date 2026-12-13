import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint()

async function rules(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath })
  return result!.messages.map((message) => message.ruleId ?? message.message)
}

describe('T001-4 visible text in a component', () => {
  it.each(['<h1>Hello</h1>', '<h1>你好</h1>', '<img alt="Lobby" src="/a.jpg" />'])(
    'fails lint: %s',
    async (markup) => {
      const code = `<template>\n  ${markup}\n</template>\n`
      expect(await rules(code, 'app/pages/index.vue')).toContain('vue/no-bare-strings-in-template')
    },
  )

  it.each([
    "<h1>{{ 'Hello' }}</h1>",
    "<h1>{{ ok ? 'Yes' : 'No' }}</h1>",
    "<h1>{{ 'Hello ' + name }}</h1>",
    "<h1>{{ name || '匿名' }}</h1>",
    '<h1>{{ `Hello ${name}` }}</h1>',
    `<img :alt="ok ? 'Lobby' : ''" src="/a.jpg" />`,
  ])('fails lint inside an expression: %s', async (markup) => {
    const code = `<template>\n  ${markup}\n</template>\n`
    expect(await rules(code, 'app/pages/index.vue')).toContain('local/no-text-in-expressions')
  })

  it.each([
    "<h1>{{ $t(ok ? 'site.yes' : 'site.no') }}</h1>",
    "<h1>{{ state === 'saved' ? $t('site.saved') : '' }}</h1>",
    '<h1>{{ $t(`site.${name}`) }}</h1>',
    "<h1 :class=\"ok ? 'big' : 'small'\">{{ count + ' / ' + total }}</h1>",
  ])('allows keys and values that are not shown: %s', async (markup) => {
    const code = `<template>\n  ${markup}\n</template>\n`
    expect(await rules(code, 'app/pages/index.vue')).toEqual([])
  })

  it('passes translated text', async () => {
    const code = "<template>\n  <h1>{{ $t('site.name') }}</h1>\n</template>\n"
    expect(await rules(code, 'app/pages/index.vue')).toEqual([])
  })
})

describe('T001-5 imports from the editor layer', () => {
  const code = "import Page from '../../layers/admin/app/pages/admin/index.vue'\nexport { Page }\n"

  it('fails in public code', async () => {
    expect(await rules(code, 'app/composables/x.ts')).toContain('no-restricted-imports')
  })

  it('passes inside the editor layer', async () => {
    expect(await rules(code, 'layers/admin/app/x.ts')).not.toContain('no-restricted-imports')
  })
})

describe('suppressions', () => {
  it('do not work', async () => {
    const code = '// eslint-disable-next-line\nexport const a: any = 1\n'
    expect(await rules(code, 'app/composables/x.ts')).toContain(
      '@typescript-eslint/no-explicit-any',
    )
  })
})
