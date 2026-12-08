// Renders the demo's sample pages to public/samples and writes app/samples.json,
// with the box of every field on each page. Run with: npm run samples -w demo
// The receipt, note and Amharic page come from the same drawing code as the detection tests.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = (p) => join(here, '..', p);
const require = createRequire(import.meta.url);
const font = (pkg, file) => readFileSync(join(require.resolve(`${pkg}/package.json`), '..', 'files', file)).toString('base64');
const draw = join(here, '../../../packages/reading-light/test/pages/draw.js');

/** One box around a run of words, in the page's own tilt. */
function boxOf(quads) {
  const [x0, y0, x1, y1] = quads[0];
  const angle = Math.atan2(y1 - y0, x1 - x0),
    c = Math.cos(-angle),
    s = Math.sin(-angle);
  const pts = quads.flatMap((q) => [0, 2, 4, 6].map((k) => [q[k] * c - q[k + 1] * s, q[k] * s + q[k + 1] * c]));
  const u0 = Math.min(...pts.map((p) => p[0])),
    u1 = Math.max(...pts.map((p) => p[0])),
    v0 = Math.min(...pts.map((p) => p[1])),
    v1 = Math.max(...pts.map((p) => p[1]));
  const pad = (v1 - v0) * 0.15,
    w = u1 - u0 + pad * 2,
    h = v1 - v0 + pad * 2;
  const cu = (u0 + u1) / 2,
    cv = (v0 + v1) / 2,
    ci = Math.cos(angle),
    si = Math.sin(angle);
  const cx = cu * ci - cv * si,
    cy = cu * si + cv * ci;
  return { x: cx - w / 2, y: cy - h / 2, w, h, angle: (angle * 180) / Math.PI };
}

/** Finds the first run of words spelling `words`. */
function find(all, words) {
  for (let i = 0; i < all.length; i++)
    if (words.every((w, k) => all[i + k]?.text === w)) return all.slice(i, i + words.length).map((q) => q.quad);
  throw new Error(`Not on the page: ${words.join(' ')}`);
}

// Box aspect: the quads are relative to width and height, so correct for the page's shape.
function relBox(quads, width, height) {
  const px = quads.map((q) => q.map((v, k) => (k % 2 ? v * height : v * width)));
  const b = boxOf(px);
  return { x: b.x / width, y: b.y / height, w: b.w / width, h: b.h / height, angle: +b.angle.toFixed(2) };
}

const drawn = [
  {
    id: 'receipt',
    name: 'Receipt photo',
    note: 'Thermal paper on a desk, at an angle, in uneven light.',
    alt: 'A photo of a shop receipt lying at an angle on a wooden desk.',
    desk: true,
    fields: [
      { id: 'store', label: 'Store', value: 'Corner Market', words: ['CORNER', 'MARKET'] },
      { id: 'date', label: 'Date', value: '12/03/2026', words: ['12/03/2026'] },
      { id: 'total', label: 'Total', value: '37.10', words: ['TOTAL', '37.10'], only: 1 },
    ],
  },
  {
    id: 'handwriting',
    name: 'Handwritten note',
    note: 'A to-do list in pen on ruled paper.',
    alt: 'A handwritten to-do list on ruled notebook paper.',
    fields: [
      { id: 'day', label: 'Day', value: 'Monday', words: ['Monday.'] },
      { id: 'meeting', label: 'Meeting', value: 'Thursday', words: ['Thursday'] },
      { id: 'pay', label: 'To pay', value: 'Water bill', words: ['water', 'bill'] },
    ],
  },
  {
    id: 'amharic',
    name: 'Amharic page',
    note: 'Printed Ge’ez script, five paragraphs.',
    alt: 'A printed page of Amharic text with a title.',
    fields: [
      { id: 'title', label: 'Title', value: 'የቡና ሥነ ሥርዓት', words: ['የቡና', 'ሥነ', 'ሥርዓት'] },
      { id: 'city', label: 'City', value: 'አዲስ አበባ', words: ['አዲስ', 'አበባ'] },
    ],
  },
];

const browser = await chromium.launch();
const samples = [];

// The article: printed from HTML, field boxes measured in the page.
{
  const page = await browser.newPage({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 1.4 });
  await page.goto('file://' + join(here, 'samples', 'article.html'));
  await page.screenshot({ path: out('public/samples/article.jpg'), type: 'jpeg', quality: 82 });
  const rects = await page.evaluate(() => {
    const rect = (el, text) => {
      const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.data.includes(text));
      const r = document.createRange();
      r.setStart(node, node.data.indexOf(text));
      r.setEnd(node, node.data.indexOf(text) + text.length);
      const b = r.getBoundingClientRect();
      return { x: b.left / 1000, y: b.top / 1300, w: b.width / 1000, h: b.height / 1300 };
    };
    return {
      title: rect(document.querySelector('h1'), 'The lamp at the end of the desk'),
      page: rect(document.querySelector('.foot span:last-child'), '14'),
    };
  });
  samples.push({
    id: 'article',
    name: 'Two-column article',
    note: 'A printed magazine page: a headline, two columns, a footer.',
    alt: 'A printed two-column article titled The lamp at the end of the desk.',
    src: '/samples/article.jpg',
    width: 1400,
    height: 1820,
    fields: [
      { id: 'title', label: 'Title', value: 'The lamp at the end of the desk', box: rects.title },
      { id: 'page', label: 'Page', value: '14', box: rects.page },
    ],
  });
  await page.close();
}

const page = await browser.newPage();
await page.setContent('<!doctype html><meta charset="utf-8"><body></body>');
await page.evaluate(
  async (fonts) => {
    for (const [family, data] of fonts) document.fonts.add(await new FontFace(family, `url(data:font/woff2;base64,${data})`).load());
  },
  [
    ['Caveat', font('@fontsource/caveat', 'caveat-latin-400-normal.woff2')],
    ['Noto Serif Ethiopic', font('@fontsource/noto-serif-ethiopic', 'noto-serif-ethiopic-ethiopic-400-normal.woff2')],
  ],
);
await page.addScriptTag({ path: draw });
for (const s of drawn) {
  const r = await page.evaluate(([n, d]) => window.renderPage(n, { desk: d }), [s.id, !!s.desk]);
  writeFileSync(out(`public/samples/${s.id}.jpg`), Buffer.from(r.jpeg, 'base64'));
  samples.push({
    id: s.id,
    name: s.name,
    note: s.note,
    alt: s.alt,
    src: `/samples/${s.id}.jpg`,
    width: r.width,
    height: r.height,
    fields: s.fields.map((f) => {
      const quads = find(r.words, f.words);
      return { id: f.id, label: f.label, value: f.value, box: relBox(f.only ? quads.slice(f.only) : quads, r.width, r.height) };
    }),
  });
}
await browser.close();

const order = ['receipt', 'article', 'handwriting', 'amharic'];
samples.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
for (const s of samples) for (const f of s.fields) for (const k in f.box) f.box[k] = +f.box[k].toFixed(5);
writeFileSync(out('app/samples.json'), JSON.stringify(samples, null, 2) + '\n');
console.log(samples.map((s) => `${s.id} ${s.width}x${s.height}`).join('\n'));
