import { defineConfig } from '@playwright/test'
import storefront from './playwright.config'

export default defineConfig({
  ...storefront,
  outputDir: 'test-results/auth',
  testMatch: '**/auth.spec.ts',
  testIgnore: [],
  use: { ...storefront.use, baseURL: 'http://127.0.0.1:5175' },
  webServer: {
    command: 'npm run dev -- --port 5175',
    url: 'http://127.0.0.1:5175',
    env: { VITE_DEMO_MODE: 'false' },
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
