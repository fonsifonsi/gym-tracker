import { defineConfig } from '@playwright/test'
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'en-US' }
export default defineConfig({
  testDir: 'e2e', timeout: 60_000, fullyParallel: true, workers: 6, reporter: 'line',
  use: { actionTimeout: 6000, baseURL: 'http://localhost:4173/gym-tracker/', ...phone, trace: 'retain-on-failure' },
  webServer: { command: 'node scripts/serve.mjs', url: 'http://localhost:4173/gym-tracker/', reuseExistingServer: true },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' }, testIgnore: /shots/ },
    { name: 'webkit', use: { browserName: 'webkit' }, testIgnore: /shots|offline/ },
    { name: 'shots', use: { browserName: 'chromium' }, testMatch: /shots/ },
  ],
})
