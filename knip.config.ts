import type { KnipConfig } from 'knip'

const RUN_BY_NUXT_TYPECHECK = ['vue-tsc']
const LOADED_FROM_FUNCTIONS = ['firebase-admin']

export default {
  workspaces: {
    '.': {
      ignoreDependencies: [...RUN_BY_NUXT_TYPECHECK, ...LOADED_FROM_FUNCTIONS],
    },
    functions: {
      entry: ['src/index.ts'],
    },
  },
} satisfies KnipConfig
