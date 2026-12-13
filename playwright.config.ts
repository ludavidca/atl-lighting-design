import { defineConfig, devices } from '@playwright/test'

const desktop = { viewport: { width: 1440, height: 900 } }
const phone = { viewport: { width: 390, height: 844 } }

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:4173' },
  webServer: [
    {
      command: 'npm run preview',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
    },
    {
      command:
        'ATL_DEV_PAGES=1 nuxt generate && sirv node_modules/.cache/dev-site/public --port 3100',
      url: 'http://localhost:3100/dev/components',
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], ...desktop } },
    { name: 'chromium-phone', use: { ...devices['Pixel 7'], ...phone } },
    { name: 'webkit-phone', use: { ...devices['iPhone 14'], ...phone } },
  ],
})
