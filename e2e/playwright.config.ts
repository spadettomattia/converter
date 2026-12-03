import { defineConfig } from '@playwright/test'

const TEST_TIMEOUT_MS = 60_000
const EXPECT_TIMEOUT_MS = 15_000

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  timeout: TEST_TIMEOUT_MS,
  expect: { timeout: EXPECT_TIMEOUT_MS },
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  outputDir: '../test-results'
})
