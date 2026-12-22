import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'smoke.spec.ts',
  forbidOnly: !!process.env.CI,
  use: { baseURL: process.env.SMOKE_URL ?? 'http://127.0.0.1:5050' },
  projects: [{ name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } }],
})
