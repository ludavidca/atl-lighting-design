import { defineConfig } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

export default defineConfig(async () => ({
  test: {
    coverage: {
      provider: 'istanbul' as const,
      include: [
        'shared/**/*.ts',
        'functions/src/**/*.ts',
        'app/composables/**/*.ts',
        'layers/admin/app/composables/**/*.ts',
        'layers/admin/app/logic/**/*.ts',
        'scripts/lib/**/*.ts',
        'build/**/*.{ts,mjs}',
      ],
      exclude: [
        '**/*.test.ts',
        'functions/src/index.ts',
        'functions/src/options.ts',
        'functions/src/editor/index.ts',
        'functions/src/editor/github.ts',
        'functions/src/photos/index.ts',
        'functions/src/photos/store.ts',
        'scripts/lib/photo-source.ts',
        'app/composables/carry.ts',
        'app/composables/gridDissolve.ts',
        'app/composables/useArrivals.ts',
        'build/cn-fonts.ts',
        'app/composables/usePageChange.ts',
        'app/composables/useReveal.ts',
        'app/composables/searchMotion.ts',
        'app/composables/useSiteContent.ts',
        'app/composables/usePageSeo.ts',
        'app/composables/useHeaderGuard.ts',
      ],
      thresholds: { perFile: true, lines: 90, branches: 90 },
    },
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['{build,scripts,shared,tests,functions/test,app,layers}/**/*.test.ts'],
          exclude: ['**/*.nuxt.test.ts', '**/*.emulator.test.ts', '**/node_modules/**'],
          testTimeout: 180_000,
          hookTimeout: 180_000,
        },
      },
      {
        test: {
          name: 'emulator',
          environment: 'node',
          include: ['tests/**/*.emulator.test.ts'],
          testTimeout: 60_000,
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
