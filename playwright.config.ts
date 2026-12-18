// End-to-end tests against the real engine (e2e-against-the-real-engine.md).
// Starts the e2e engine (e2e/engine.mjs; build it once with `npm run
// e2e:engine`) and a Vite dev server pointed at it, then runs e2e/. The dev
// server, not dist/, because the development sign-in exists only in dev builds.

import { defineConfig, devices } from '@playwright/test'
import { ENGINE_PORT } from './e2e/engine.mjs'

const UI_PORT = 5175
const CI = Boolean(process.env.CI)

export default defineConfig({
  testDir: 'e2e',
  // One engine and one database for the run, shared by parallel tests: each
  // test makes its own competition and reads only that (e2e-foundations.md
  // WI-4). Four workers is about where the longest journey, not the count of
  // tests, sets the run's length.
  fullyParallel: true,
  workers: CI ? 2 : 4,
  // The day journeys run a dozen steps against a real engine: about 22 s on a
  // laptop and past Playwright's 30 s default on a CI runner, which then cut
  // the test off at whatever step it had reached. Each assertion keeps its own
  // 5 s, so a real hang still fails fast.
  timeout: 90_000,
  forbidOnly: CI,
  retries: 0,
  reporter: CI
    ? [['list'], ['html', { open: 'never' }], ['./e2e/coverage-reporter.ts']]
    : [['list'], ['./e2e/coverage-reporter.ts']],
  use: {
    baseURL: `http://localhost:${UI_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    // A phone at 375 px: the floor every screen must still work at (the
    // persona-viewport rule, CLAUDE.md; persona-viewports.md).
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'node e2e/engine.mjs start',
      url: `http://localhost:${ENGINE_PORT}/openapi/v1.json`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `vite --port ${UI_PORT} --strictPort`,
      url: `http://localhost:${UI_PORT}`,
      reuseExistingServer: false,
      env: { VITE_API_BASE: `http://localhost:${ENGINE_PORT}`, VITE_AUTH_MODE: 'mock' },
    },
  ],
})
