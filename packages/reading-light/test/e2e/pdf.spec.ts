import { expect, test } from '@playwright/test';

// A letter-size page with two columns of known text, printed to PDF by Chromium.
const W = 816,
  H = 1056;
const html = `<!doctype html><meta charset="utf-8">
<style>
  @page { size: ${W}px ${H}px; margin: 0 }
  body { margin: 0; width: ${W}px; height: ${H}px; font: 15px/1.5 'DejaVu Serif', serif; }
  h1 { position: absolute; left: 72px; top: 60px; margin: 0; font: bold 30px 'DejaVu Sans', sans-serif; }
  .col { position: absolute; top: 140px; width: 320px; }
  .total { position: absolute; left: 72px; top: 900px; font: 18px 'DejaVu Sans Mono', monospace; }
</style>
<h1>Quarterly supplier summary</h1>
<div class="col" style="left:72px">Orders from the three main suppliers grew steadily over the quarter. Deliveries were on time in most weeks, and the two late shipments were credited on the next invoice.</div>
<div class="col" style="left:424px">Paper and packaging costs rose slightly. The new contract with the print shop fixes prices until the end of the year, which should keep the budget steady.</div>
<div class="total">Total due 4,812.50</div>`;

test('pdfToPage renders the page and finds every word where it is printed', async ({ page, browser }) => {
  // Print the page, and note where each word sits on it.
  const source = await browser.newPage();
  await source.setContent(html);
  const expected: { text: string; cx: number; cy: number }[] = await source.evaluate(() => {
    const out: { text: string; cx: number; cy: number }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode as Text;
      for (const m of node.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(node, m.index!);
        r.setEnd(node, m.index! + m[0].length);
        const b = r.getBoundingClientRect();
        out.push({ text: m[0], cx: (b.left + b.width / 2) / 816, cy: (b.top + b.height / 2) / 1056 });
      }
    }
    return out;
  });
  const pdf = await source.pdf({ width: `${W}px`, height: `${H}px`, printBackground: true });
  await source.close();

  const logs: string[] = [];
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && logs.push(m.text()));
  await page.goto('/pdf.html');
  await page.waitForFunction(() => 'readPdf' in window);
  const result = await page.evaluate(([b64]) => (window as any).readPdf(b64, 1), [pdf.toString('base64')]);

  expect(result.type).toBe('image/png');
  expect(Math.max(result.width, result.height)).toBe(1600);
  expect(result.width / result.height).toBeCloseTo(W / H, 2);

  const words: { text: string; x: number; y: number; w: number; h: number }[] = result.words;
  expect(words.map((q) => q.text).sort()).toEqual(expected.map((q) => q.text).sort());
  const left = [...words];
  for (const e of expected) {
    const i = left.findIndex((q) => q.text === e.text && Math.abs(q.x + q.w / 2 - e.cx) < 0.01 && Math.abs(q.y + q.h / 2 - e.cy) < 0.01);
    expect(i, `"${e.text}" at ${e.cx.toFixed(3)}, ${e.cy.toFixed(3)}`).toBeGreaterThanOrEqual(0);
    left.splice(i, 1);
  }
  expect(logs).toEqual([]);
});
