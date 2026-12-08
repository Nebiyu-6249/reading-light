// Records .github/assets/demo.gif: every frame is rendered on a paused clock and captured
// at 2x, so the text stays sharp and the timing is exact however slow the capture is.
// Run from the repository root after building the package: node scripts/record-readme/record.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'rolldown';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const FPS = 20;
const READ = 3200; // reading before the model answers, after the first frame
const AFTER = 3400; // from the answer to the end, including the hold
const LEAD = 1300;
const CROP = 1017; // ends between two lines of text in both columns // reading before the first frame, so it already shows the light

const work = mkdtempSync(join(tmpdir(), 'record-'));
await build({
  input: here('./page.tsx'),
  platform: 'browser',
  resolve: { alias: { 'reading-light': here('../../packages/reading-light/src/index.ts') } },
  transform: { define: { 'process.env.NODE_ENV': '"production"', CROP: String(CROP) } },
  onLog: (level, log, handler) => log.code !== 'MODULE_LEVEL_DIRECTIVE' && handler(level, log),
  output: { dir: join(work, 'js'), entryFileNames: '[name].js', format: 'esm' },
  logLevel: 'warn',
});

// The top of the article sample, in landscape.
const article = execFileSync('ffmpeg', [
  '-v', 'error', '-i', here('../../apps/demo/public/samples/article.jpg'),
  '-vf', `crop=1400:${CROP}:0:0`, '-q:v', '2', '-f', 'mjpeg', '-',
]);

const html = `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; background: #fbfaf6; color: #141414; font: 15px Inter, system-ui, sans-serif; }
  .scene { display: grid; grid-template-columns: 560px minmax(0, 1fr); gap: 40px; padding: 28px; width: 920px; box-sizing: border-box; align-items: start; }
  .page { border: 1px solid #d9d7cf; background: #fff; }
  .form { margin: 0; padding-top: 6px; display: grid; gap: 14px; }
  .state { margin: 0 0 18px; color: #5b5b57; font-size: 14px; }
  .heading { margin: 0; color: #5b5b57; font-size: 14px; }
  label { display: grid; gap: 6px; font-size: 14px; }
  label input { width: 100%; box-sizing: border-box; }
  input { font: 16px Inter, system-ui, sans-serif; color: #141414; padding: 9px 10px; border: 1px solid #d9d7cf; background: #fff; outline: none; }
</style><div id="root"></div><script type="module" src="/js/page.js"></script>`;

const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(html);
  if (path === '/page.jpg') return res.writeHead(200, { 'content-type': 'image/jpeg' }).end(article);
  try {
    res.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(join(work, path)));
  } catch {
    res.writeHead(404).end();
  }
}).listen(4420);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 920, height: 480 }, deviceScaleFactor: 2 });
await page.clock.install({ time: 0 });
await page.clock.pauseAt(1000);
// Web animations run on the document timeline, not the page clock: hold each one and
// move it by hand along with the clock.
await page.addInitScript(() => {
  const anims = [];
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (keyframes, options) {
    const a = animate.call(this, keyframes, options);
    a.pause();
    anims.push({ a, start: performance.now(), end: (options.delay ?? 0) + options.duration, done: false });
    return a;
  };
  window.stepAnimations = () => {
    const now = performance.now();
    for (const r of anims) {
      if (r.done || r.a.playState === 'idle') continue;
      const t = now - r.start;
      if (t >= r.end) {
        r.done = true;
        r.a.finish();
      } else r.a.currentTime = t;
    }
  };
});
await page.goto('http://localhost:4420/');
await page.locator('img').waitFor();
await page.evaluate(() => document.querySelector('img').decode());
// Let detection finish: it waits on a timer and an import, so run the clock in small steps.
for (let i = 0; i < 40; i++) {
  await page.clock.runFor(16);
  await page.waitForTimeout(25);
}

const frames = mkdtempSync(join(tmpdir(), 'frames-'));
const clip = { x: 0, y: 0, width: 920, height: Math.ceil((await page.locator('.scene').boundingBox()).height) };
let n = 0;
const step = 1000 / FPS;
const shoot = async () => {
  await page.evaluate(() => window.stepAnimations());
  writeFileSync(join(frames, `${String(n++).padStart(4, '0')}.png`), await page.screenshot({ clip }));
};
const run = async (ms) => {
  for (let t = 0; t < ms; t += step) {
    await page.clock.runFor(step);
    await shoot();
  }
};
await page.clock.runFor(LEAD);
await shoot();
await run(READ);
await page.evaluate(() => window.answer());
await run(AFTER);
await browser.close();
server.close();

const out = here('../../.github/assets/demo.gif');
execFileSync('ffmpeg', [
  '-v', 'error', '-y', '-framerate', String(FPS), '-i', join(frames, '%04d.png'),
  '-vf', 'split[a][b];[a]palettegen=max_colors=48:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
  '-loop', '0', out,
]);
console.log(`${n} frames, ${clip.width * 2}x${clip.height * 2}, ${readFileSync(out).length} bytes`);
rmSync(work, { recursive: true });
rmSync(frames, { recursive: true });
