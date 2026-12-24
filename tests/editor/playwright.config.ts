import { defineConfig, devices } from '@playwright/test'

const HOSTING = process.env.ATL_HOSTING_URL ?? 'http://127.0.0.1:5050'

export default defineConfig({
  testDir: '.',
  forbidOnly: !!process.env.CI,
  workers: 1,
  timeout: 90_000,
  globalSetup: './secrets.ts',
  use: { baseURL: HOSTING, viewport: { width: 1440, height: 900 } },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'webkit',
      grep: /@webkit/,
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: 'node tests/editor/fake-github-server.ts',
    url: `http://127.0.0.1:${process.env.FAKE_GITHUB_PORT ?? '9290'}/fake/file?path=`,
    reuseExistingServer: false,
    cwd: '../..',
  },
})
