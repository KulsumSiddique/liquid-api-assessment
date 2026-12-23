import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  // Public service: strictly one request at a time.
  workers: 1,
  fullyParallel: false,
  // Never re-run a failed test: a flaky or wrong response must stay visible.
  // Transport-level retries live in src/client.ts and never see an assertion.
  retries: 0,
  // Generous because one test may make several requests, each with its own timeout and retries.
  timeout: 120_000,
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    ['json', { outputFile: 'reports/results.json' }],
  ],
});
