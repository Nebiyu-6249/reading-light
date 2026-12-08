// Detection on drawn pages: printed, handwritten and blank, flat and photographed on a desk.
// Pages are drawn in Chromium (real fonts, real text rendering), detection runs here in Node.
// Set PAGES_OUT=dir to save each page with found (red) and expected (blue) boxes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { detectWords } from '../src/core';
import type { DetectedWord } from '../src/types';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) =>
  readFileSync(join(require.resolve(`${pkg}/package.json`), '..', 'files', file)).toString('base64');

type Quad = number[];
type Drawn = { width: number; height: number; rgba: string; words: Quad[] };

// Share of the words on the page that must be found.
const NEEDED: Record<string, number> = {
  article: 0.95,
  invoice: 0.95,
  amharic: 0.95,
  screenshot: 0.95,
  receipt: 0.75,
  handwriting: 0.75,
  cursive: 0.75,
  blank: 0,
};

let browser: Browser;
let page: Page;
const report: string[] = [];

beforeAll(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
  await page.setContent('<!doctype html><meta charset="utf-8"><body></body>');
  await page.evaluate(
    async (fonts) => {
      for (const [family, data] of fonts) {
        const face = new FontFace(family, `url(data:font/woff2;base64,${data})`);
        document.fonts.add(await face.load());
      }
    },
    [
      ['Caveat', font('@fontsource/caveat', 'caveat-latin-400-normal.woff2')],
      ['Dancing Script', font('@fontsource/dancing-script', 'dancing-script-latin-400-normal.woff2')],
      ['Noto Serif Ethiopic', font('@fontsource/noto-serif-ethiopic', 'noto-serif-ethiopic-ethiopic-400-normal.woff2')],
    ] as [string, string][],
  );
  await page.addScriptTag({ path: join(import.meta.dirname, 'pages', 'draw.js') });
}, 60_000);

afterAll(async () => {
  await browser?.close();
  if (report.length) console.log(['page                 words  found  recall  precision', ...report].join('\n'));
});

function corners(q: DetectedWord, W: number, H: number): Quad {
  const w = q.w * W,
    h = q.h * H,
    cx = q.x * W + w / 2,
    cy = q.y * H + h / 2,
    a = ((q.angle ?? 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].flatMap(([x, y]) => [cx + x! * c - y! * s, cy + x! * s + y! * c]);
}

/**
 * Pairs found boxes with drawn words, one to one. A word counts as found when a box is centered on it
 * and is not much wider than it, so two words merged into one box count as one miss.
 */
function match(found: Quad[], expected: Quad[]): number {
  const used = new Set<number>();
  let hits = 0;
  for (const q of expected) {
    const ox = q[0]!,
      oy = q[1]!;
    const w = Math.hypot(q[2]! - ox, q[3]! - oy),
      h = Math.hypot(q[6]! - ox, q[7]! - oy);
    const ux = (q[2]! - ox) / w,
      uy = (q[3]! - oy) / w,
      vx = (q[6]! - ox) / h,
      vy = (q[7]! - oy) / h;
    const cx = (q[0]! + q[4]!) / 2,
      cy = (q[1]! + q[5]!) / 2;
    let best = -1,
      dist = Infinity;
    found.forEach((f, i) => {
      if (used.has(i)) return;
      const fx = (f[0]! + f[4]!) / 2 - cx,
        fy = (f[1]! + f[5]!) / 2 - cy;
      const du = fx * ux + fy * uy,
        dv = fx * vx + fy * vy;
      const fw = Math.hypot(f[2]! - f[0]!, f[3]! - f[1]!);
      if (Math.abs(du) > w / 2 + h * 0.3 || Math.abs(dv) > h * 0.9 || fw > w * 1.35 + h * 1.1) return;
      const d = Math.hypot(du, dv);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    if (best >= 0) {
      used.add(best);
      hits++;
    }
  }
  return hits;
}

const out = process.env.PAGES_OUT;
if (out) mkdirSync(out, { recursive: true });

describe('detectWords on drawn pages', () => {
  for (const name of Object.keys(NEEDED))
    for (const desk of [false, true]) {
      const label = `${name}${desk ? ' on a desk' : ''}`;
      it(label, async () => {
        const drawn: Drawn = await page.evaluate(([n, d]) => (window as any).drawPage(n, { desk: d }), [name, desk] as const);
        const bytes = Buffer.from(drawn.rgba, 'base64');
        const image = { data: new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.length), width: drawn.width, height: drawn.height };
        const found = detectWords(image).map((q) => corners(q, drawn.width, drawn.height));
        const hits = match(found, drawn.words);
        const recall = drawn.words.length ? hits / drawn.words.length : 1;
        const precision = found.length ? hits / found.length : 1;
        report.push(
          `${label.padEnd(20)} ${String(drawn.words.length).padStart(5)} ${String(found.length).padStart(6)}  ${(recall * 100).toFixed(1).padStart(5)}%  ${(precision * 100).toFixed(1).padStart(8)}%`,
        );
        if (out) {
          const png = await page.evaluate(([f, e]) => (window as any).overlay(f, e), [found, drawn.words] as const);
          writeFileSync(join(out, `${name}${desk ? '-desk' : ''}.png`), Buffer.from(png, 'base64'));
        }
        if (name === 'blank') expect(found).toEqual([]);
        else {
          expect(recall).toBeGreaterThanOrEqual(NEEDED[name]!);
          // Splitting a word in two still lights it, so recall allows it; precision keeps splits in check.
          expect(precision).toBeGreaterThanOrEqual(0.7);
        }
      }, 30_000);
    }
});
