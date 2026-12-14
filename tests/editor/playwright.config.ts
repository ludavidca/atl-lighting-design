import { defineConfig, devices } from '@playwright/test'

const HOSTING = `http://127.0.0.1:${String(5050 + Number(process.env.EDITOR_PORT_OFFSET ?? '0'))}`

export default defineConfig({
  testDir: '.',
  forbidOnly: !!process.env.CI,
  workers: 1,
  timeout: 90_000,
  globalSetup: './secrets.ts',
  use: { baseURL: HOSTING, ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
  webServer: {
    command: 'node tests/editor/fake-github-server.ts',
    url: `http://127.0.0.1:${process.env.FAKE_GITHUB_PORT ?? '9290'}/fake/file?path=`,
    reuseExistingServer: false,
    cwd: '../..',
  },
})
