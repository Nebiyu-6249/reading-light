// Renders the sample pages in scripts/samples to images in public/samples.
// Run with: node scripts/render-samples.mjs
import { chromium } from 'playwright';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, basename } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 1.4 });
for (const file of await readdir(join(here, 'samples'))) {
  if (!file.endsWith('.html')) continue;
  await page.goto('file://' + join(here, 'samples', file));
  const out = join(here, '..', 'public', 'samples', basename(file, '.html') + '.jpg');
  await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
  console.log('wrote', out);
}
await browser.close();
