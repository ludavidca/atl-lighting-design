import prettier from 'eslint-config-prettier'
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    ignores: ['**/.claude/**', '**/lib/**', 'test-results/**', 'playwright-report/**'],
  },
  {
    linterOptions: { noInlineConfig: true },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': true },
      ],
    },
  },
  {
    files: ['**/*.vue'],
    rules: {
      'vue/no-bare-strings-in-template': 'error',
      'vue/no-useless-mustaches': 'error',
      'vue/no-useless-v-bind': 'error',
    },
  },
  {
    files: ['**/*.{ts,mjs,js,vue}'],
    ignores: ['layers/admin/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/layers/admin', '**/layers/admin/**', '#layers/admin', '#layers/admin/**'],
              message: 'Public code cannot import from the editor layer.',
            },
          ],
        },
      ],
    },
  },
).append(prettier)
