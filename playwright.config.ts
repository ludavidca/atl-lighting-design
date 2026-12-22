import { defineConfig, devices } from '@playwright/test'
import { DEV, DEV_PORT, PREVIEW, PREVIEW_PORT } from './tests/e2e/support/servers'

const desktop = { viewport: { width: 1440, height: 900 } }
const phone = { viewport: { width: 390, height: 844 } }

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: PREVIEW },
  webServer: [
    {
      command: `sirv .output/public --port ${PREVIEW_PORT}`,
      url: PREVIEW,
      reuseExistingServer: false,
    },
    {
      command: `node scripts/fetch-photos.ts tests/fixtures/gallery tests/fixtures/content && ATL_CONTENT=tests/fixtures/content ATL_DEV_PAGES=1 nuxt generate && sirv node_modules/.cache/dev-site/public --port ${DEV_PORT}`,
      url: `${DEV}/dev/components`,
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], ...desktop } },
    { name: 'chromium-phone', grep: /@phone/, use: { ...devices['Pixel 7'], ...phone } },
    { name: 'webkit-phone', grep: /@phone/, use: { ...devices['iPhone 14'], ...phone } },
  ],
})
