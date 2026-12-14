import type { KnipConfig } from 'knip'

const RUN_BY_NUXT_TYPECHECK = ['vue-tsc']

export default {
  workspaces: {
    '.': {
      ignoreDependencies: RUN_BY_NUXT_TYPECHECK,
    },
    functions: {
      entry: ['src/index.ts'],
    },
  },
} satisfies KnipConfig
