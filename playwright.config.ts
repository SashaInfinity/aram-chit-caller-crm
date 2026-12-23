import { defineConfig, devices } from '@playwright/test'

const url = process.env.DEMO_URL ?? 'http://localhost:4173/'
export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: true, workers: 4, timeout: 30_000, reporter: 'list', retries: 0,
  use: { channel: 'chrome', baseURL: url, trace: 'retain-on-failure', locale: 'en-IN', timezoneId: 'Asia/Kolkata' },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }, { name: 'mobile', use: { ...devices['Pixel 7'] } }],
  webServer: process.env.DEMO_URL ? undefined : { command: 'npm run preview', url, reuseExistingServer: true },
})
