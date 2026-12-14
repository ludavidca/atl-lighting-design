import prettier from 'eslint-config-prettier'
import tseslint from 'typescript-eslint'
import withNuxt from './.nuxt/eslint.config.mjs'
import noTextInExpressions from './build/lint/no-text-in-expressions.mjs'

const EDITOR_LAYER = {
  group: ['**/layers/admin', '**/layers/admin/**', '\\#layers/admin', '\\#layers/admin/**'],
  message: 'Public code cannot import from the editor layer.',
}

const HTML_MESSAGE =
  'Content text is not checked for HTML, so it must only be shown through Vue text escaping.'

const LOADERS = ['$fetch', 'useFetch', 'useLazyFetch', 'useAsyncData', 'useLazyAsyncData']
const FIREBASE_COMPOSABLES = [
  'useFirebaseApp',
  'useFirebaseAuth',
  'useCurrentUser',
  'getCurrentUser',
  'useFirestore',
  'useDocument',
  'useCollection',
  'useDatabase',
  'useDatabaseObject',
  'useDatabaseList',
  'useFirebaseStorage',
  'useStorageFile',
  'useStorageFileUrl',
  'useStorageFileMetadata',
]
const COMPONENT_MESSAGE =
  'Components only display: load data and use browser storage in a page or composable, and pass it in as props.'

const COMPONENT_LOADING = [
  {
    group: ['firebase', 'firebase/**', '@firebase/**', 'vuefire', 'nuxt-vuefire', 'ofetch'],
    message: COMPONENT_MESSAGE,
  },
  {
    group: ['\\#imports', '\\#app', '\\#app/**', 'nuxt/app'],
    importNames: [...LOADERS, ...FIREBASE_COMPOSABLES],
    message: COMPONENT_MESSAGE,
  },
]

const componentRules = (patterns) => ({
  'no-restricted-globals': [
    'error',
    ...[...LOADERS, ...FIREBASE_COMPOSABLES, 'fetch', 'localStorage', 'sessionStorage'].map(
      (name) => ({ name, message: COMPONENT_MESSAGE }),
    ),
  ],
  'no-restricted-properties': [
    'error',
    ...['window', 'globalThis', 'self'].flatMap((object) =>
      ['fetch', 'localStorage', 'sessionStorage'].map((property) => ({
        object,
        property,
        message: COMPONENT_MESSAGE,
      })),
    ),
  ],
  'no-restricted-imports': ['error', { patterns }],
})

export default withNuxt(
  {
    ignores: [
      '**/.claude/**',
      'functions/lib/**',
      'test-results/**',
      'playwright-report/**',
      'coverage/**',
    ],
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
  ...tseslint.configs.strictTypeChecked
    .filter((config) => config.name !== 'typescript-eslint/base')
    .map((config) => ({ ...config, files: ['**/*.{ts,mts,vue}'] })),
  {
    files: ['**/*.{ts,mts,vue}'],
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
    languageOptions: {
      parserOptions: {
        project: [
          './.nuxt/tsconfig.app.json',
          './.nuxt/tsconfig.shared.json',
          './.nuxt/tsconfig.node.json',
          './tsconfig.tools.json',
          './functions/tsconfig.json',
        ],
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: ['.vue'],
      },
    },
  },
  {
    files: ['**/*.{ts,mts,js,mjs,vue}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'AssignmentExpression > MemberExpression.left:matches([property.name=/^(innerHTML|outerHTML)$/], [property.value=/^(innerHTML|outerHTML)$/])',
          message: HTML_MESSAGE,
        },
      ],
    },
  },
  {
    files: ['**/*.vue'],
    plugins: { local: { rules: { 'no-text-in-expressions': noTextInExpressions } } },
    rules: {
      'vue/no-bare-strings-in-template': 'error',
      'local/no-text-in-expressions': 'error',
      'vue/no-v-html': 'error',
      'vue/no-restricted-v-bind': [
        'error',
        { argument: '/^(innerHTML|inner-html|outerHTML|outer-html)$/', message: HTML_MESSAGE },
      ],
    },
  },
  {
    files: ['**/*.{ts,mjs,js,vue}'],
    ignores: ['layers/admin/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [EDITOR_LAYER] }],
    },
  },
  {
    files: ['app/components/**'],
    rules: componentRules([EDITOR_LAYER, ...COMPONENT_LOADING]),
  },
  {
    files: ['layers/admin/app/components/**'],
    rules: componentRules(COMPONENT_LOADING),
  },
).append(prettier)
