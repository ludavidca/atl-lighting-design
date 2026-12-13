import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'smoke.spec.ts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: process.env.SMOKE_URL ?? 'http://127.0.0.1:5050' },
  projects: [{ name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } }],
})
