import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:4401', trace: 'off' },
  webServer: { command: 'node test/e2e/server.mjs', url: 'http://localhost:4401', reuseExistingServer: !process.env.CI },
});
