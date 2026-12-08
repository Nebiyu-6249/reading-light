import { defineConfig } from '@playwright/test';

// Runs against the static export (build first with `npm run build`), or against a
// deployed copy when DEMO_URL is set.
const live = process.env.DEMO_URL;

export default defineConfig({
  testDir: 'test',
  use: { baseURL: live ?? 'http://localhost:4410', trace: 'off' },
  webServer: live ? undefined : { command: 'node test/serve.mjs', url: 'http://localhost:4410', reuseExistingServer: true },
});
