import { defineConfig } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

export default defineConfig(async () => ({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['{build,scripts,shared,tests,functions/test,app}/**/*.test.ts'],
          exclude: ['**/*.nuxt.test.ts', '**/node_modules/**'],
          testTimeout: 180_000,
          hookTimeout: 180_000,
        },
      },
      await defineVitestProject({
        test: {
          name: 'nuxt',
          include: ['{app,layers,tests}/**/*.nuxt.test.ts'],
          environment: 'nuxt',
        },
      }),
    ],
  },
}))
