// Renders the link preview image (app/opengraph-image.png, 1200x630) and the icons from
// the built demo: the article sample part way through being read. Build first, then run
// with: npm run og -w demo
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import '../test/serve.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = (p) => join(here, '..', p);
const browser = await chromium.launch();

// The page, mid read.
const demo = await browser.newPage({ viewport: { width: 1280, height: 1400 }, deviceScaleFactor: 2 });
await demo.emulateMedia({ reducedMotion: 'no-preference' });
await demo.goto('http://localhost:4410/');
await demo.locator('figure img').waitFor();
await demo.waitForTimeout(2600);
const shot = await demo.locator('figure img').locator('..').screenshot();
await demo.close();

const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await card.setContent(`<!doctype html><meta charset="utf-8">
<style>
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #fbfaf6; color: #141414; position: relative; }
  .text { position: absolute; left: 72px; top: 72px; width: 560px; }
  .name { font: 22px 'JetBrains Mono', monospace; color: #5b5b57; }
  h1 { margin: 40px 0 0; font: 66px/1.06 'Bitstream Charter', Charter, Georgia, serif; letter-spacing: -0.01em; }
  .foot { position: absolute; left: 72px; bottom: 64px; font: 24px Inter, sans-serif; color: #5b5b57; }
  .page { position: absolute; left: 700px; top: 56px; width: 560px; border: 1px solid #d9d7cf; background: #fff; }
  .page img { display: block; width: 100%; }
</style>
<div class="text">
  <div class="name">reading-light</div>
  <h1>Let people watch the page being read.</h1>
</div>
<div class="foot">A React component for the wait after an upload.</div>
<div class="page"><img src="data:image/png;base64,${shot.toString('base64')}"></div>`);
await card.waitForTimeout(200);
writeFileSync(out('app/opengraph-image.png'), await card.screenshot());
writeFileSync(out('app/twitter-image.png'), await card.screenshot());
writeFileSync(out('app/opengraph-image.alt.txt'), 'The words of a printed article lighting up in reading order, under the headline: Let people watch the page being read.');
writeFileSync(out('app/twitter-image.alt.txt'), 'The words of a printed article lighting up in reading order, under the headline: Let people watch the page being read.');

// The icon: lines of text with a marker stroke through the middle one.
writeFileSync(out('app/icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">\n${SVG_BODY()}\n</svg>\n`);
const icon = await browser.newPage({ viewport: { width: 32, height: 32 }, deviceScaleFactor: 1 });
const png = async (size, alpha = false) => {
  await icon.setViewportSize({ width: size, height: size });
  await icon.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">${SVG_BODY()}</svg>`);
  // Icons inside an .ico must be RGBA; the corners outside the rounded square stay clear.
  return icon.screenshot({ omitBackground: alpha });
};
writeFileSync(out('app/apple-icon.png'), await png(180));
writeFileSync(out('app/favicon.ico'), ico([await png(32, true), await png(16, true)]));
await browser.close();
process.exit(0);

/** An ICO file holding PNG images. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach((img, i) => {
    const size = img.readUInt32BE(16);
    const e = 6 + 16 * i;
    head.writeUInt8(size % 256, e);
    head.writeUInt8(size % 256, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(img.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += img.length;
  });
  return Buffer.concat([head, ...images]);
}

function SVG_BODY() {
  return `<rect width="32" height="32" rx="6" fill="#fbfaf6"/>
<path d="M5 13.5 L27.5 12.5 L27 19.5 L4.5 20.5 Z" fill="#ffd60a"/>
<rect x="6" y="8" width="20" height="2.4" fill="#141414"/>
<rect x="6" y="15.4" width="20" height="2.4" fill="#141414"/>
<rect x="6" y="22.8" width="13" height="2.4" fill="#141414"/>`;
}
