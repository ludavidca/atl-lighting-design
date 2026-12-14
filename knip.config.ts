import type { KnipConfig } from 'knip'

const INSTALLED_AHEAD_OF_TICKET: Record<string, number> = {
  'firebase-admin': 6,
  'firebase-functions': 6,
}

const RUN_BY_NUXT_TYPECHECK = ['vue-tsc']

export default {
  workspaces: {
    '.': {
      ignoreDependencies: RUN_BY_NUXT_TYPECHECK,
    },
    functions: {
      entry: ['src/index.ts'],
      ignoreDependencies: Object.keys(INSTALLED_AHEAD_OF_TICKET),
    },
  },
} satisfies KnipConfig
