import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// The tests use the finished build, served from a sub-folder as GitHub Pages does.
export const BASE = 'http://localhost:4173/chess/'
const chromium = existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: BASE, launchOptions: chromium },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1360, height: 860 }, locale: 'en-GB' } },
    { name: 'phone', use: { ...devices['iPhone 15'], defaultBrowserType: 'chromium', locale: 'ar-DZ' } },
    // Safari's engine, for what differs there: storage, workers, touch.
    ...(process.env.CI ? [{ name: 'safari', testMatch: /pages|learn/, use: { ...devices['iPhone 15'], locale: 'fr-FR' } }] : []),
  ],
  webServer: { command: 'node e2e/serve.mjs', url: BASE, reuseExistingServer: !process.env.CI },
})
