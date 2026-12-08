import { defineConfig } from '@playwright/test';

// Runs against the static export: build first with `npm run build`.
export default defineConfig({
  testDir: 'test',
  use: { baseURL: 'http://localhost:4410', trace: 'off' },
  webServer: { command: 'node test/serve.mjs', url: 'http://localhost:4410', reuseExistingServer: true },
});
