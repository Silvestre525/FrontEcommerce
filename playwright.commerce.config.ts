import { defineConfig } from '@playwright/test'
import auth from './playwright.auth.config'
export default defineConfig({
  ...auth,
  outputDir: 'test-results/commerce',
  testMatch: '**/commerce.spec.ts',
  use: { ...auth.use, baseURL: 'http://127.0.0.1:5176' },
  webServer: {
    command: 'npm run dev -- --port 5176',
    url: 'http://127.0.0.1:5176',
    env: { VITE_DEMO_MODE: 'false' },
    reuseExistingServer: false,
    timeout: 30000,
  },
})
