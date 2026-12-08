import { expect, test, type Page } from '@playwright/test';

// Every console message and page error, so each test can assert there are none.
async function open(page: Page, query = '') {
  const logs: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    // What a screen reader would be told: each new text of the status region.
    (window as any).said = [];
    new MutationObserver(() => {
      const el = document.querySelector('[role="status"]');
      const text = el?.textContent ?? '';
      const said = (window as any).said as string[];
      if (text && said[said.length - 1] !== text) said.push(text);
      if (!text && said.length && said[said.length - 1] !== '') said.push('');
    }).observe(document, { subtree: true, childList: true, characterData: true });
    // Count animation frames, to prove that nothing runs when it should not.
    const raf = window.requestAnimationFrame.bind(window);
    (window as any).frames = 0;
    window.requestAnimationFrame = (cb) => {
      (window as any).frames++;
      return raf(cb);
    };
  });
  await page.goto('/' + query);
  await page.locator('img').waitFor();
  return logs;
}

/** Share of the overlay that is lit, and the lit area's bounds in canvas pixels. */
function lit(page: Page) {
  return page.evaluate(() => {
    const src = document.querySelector('canvas')!;
    // Read a copy, so the overlay itself is never read back.
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(src, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0,
      top = Infinity,
      bottom = -1,
      full = 0;
    for (let y = 0; y < c.height; y++) {
      let row = 0;
      for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]! > 0) row++;
      n += row;
      if (row) {
        top = Math.min(top, y);
        bottom = y;
      }
      if (row === c.width) full++;
    }
    return { share: n / (c.width * c.height), top, bottom, fullRows: full, hash: c.toDataURL().length };
  });
}

const fixture = (page: Page, js: string) => page.evaluate(`window.fixture.${js}`);
const completed = (page: Page) => page.evaluate(() => window.fixture.completed);
const said = (page: Page) => page.evaluate(() => (window as any).said as string[]);

test('lights words in reading order, then finishes and reports once', async ({ page }) => {
  const logs = await open(page);
  await page.waitForTimeout(1200);
  const a = await lit(page);
  await page.waitForTimeout(1200);
  const b = await lit(page);
  expect(a.share).toBeGreaterThan(0.005);
  expect(b.share).toBeGreaterThan(a.share);
  // Reading starts at the top of the page.
  expect(a.top).toBeLessThan(a.bottom);
  await fixture(page, "setStatus('done')");
  await page.waitForTimeout(450);
  const c = await lit(page);
  expect(c.share).toBeGreaterThan(b.share * 1.5);
  await expect.poll(() => completed(page)).toBe(1);
  await page.waitForTimeout(500);
  expect(await completed(page)).toBe(1);
  expect(logs).toEqual([]);
});

test('tells screen readers once when reading starts and once when it ends', async ({ page }) => {
  const logs = await open(page, '?speed=12');
  // At this speed the page is read several times before the answer comes.
  await page.waitForTimeout(4000);
  await fixture(page, "setStatus('done')");
  await expect.poll(() => completed(page)).toBe(1);
  expect(await said(page)).toEqual(['Reading document', 'Finished reading']);
  await expect(page.getByRole('status')).toHaveText('Finished reading');
  expect(logs).toEqual([]);
});

test('falls back to a sweep, without console errors, when the image is on another origin', async ({ page }) => {
  const logs = await open(page, '?src=http://127.0.0.1:4402/page.jpg');
  await expect(page.locator('img')).toHaveJSProperty('complete', true);
  expect(await page.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.waitForTimeout(900);
  const a = await lit(page);
  await page.waitForTimeout(600);
  const b = await lit(page);
  // A sweep tints whole rows, and moves down.
  expect(a.fullRows).toBeGreaterThan(10);
  expect(b.bottom).toBeGreaterThan(a.bottom);
  expect(logs).toEqual([]);
});

test('sweeps a blank page, then clears on done', async ({ page }) => {
  const logs = await open(page, '?src=blank');
  await page.waitForTimeout(800);
  expect((await lit(page)).fullRows).toBeGreaterThan(10);
  await fixture(page, "setStatus('done')");
  await expect.poll(() => completed(page)).toBe(1);
  await page.waitForTimeout(100);
  expect((await lit(page)).share).toBe(0);
  expect(logs).toEqual([]);
});

test('keeps the light aligned when the page is resized', async ({ page }) => {
  const logs = await open(page);
  await page.waitForTimeout(1500);
  const before = await lit(page);
  await fixture(page, 'setWidth(400)');
  await page.waitForTimeout(100);
  const sizes = await page.evaluate(() => {
    const img = document.querySelector('img')!.getBoundingClientRect();
    const canvas = document.querySelector('canvas')!;
    const box = canvas.getBoundingClientRect();
    return { img: [img.width, img.height], box: [box.width, box.height], px: [canvas.width, canvas.height], dpr: devicePixelRatio };
  });
  expect(sizes.box).toEqual(sizes.img);
  expect(sizes.px).toEqual(sizes.img.map((v) => Math.round(v * sizes.dpr)));
  const after = await lit(page);
  // The same part of the page is lit, at the new size.
  expect(after.top / sizes.px[1]!).toBeCloseTo(before.top / (sizes.px[1]! * 1.5), 1);
  expect(logs).toEqual([]);
});

test('with reduced motion, nothing moves and the states are still distinct', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const logs = await open(page);
  await page.waitForTimeout(800);
  const a = await lit(page);
  const framesA = await page.evaluate(() => (window as any).frames);
  await page.waitForTimeout(800);
  const b = await lit(page);
  const framesB = await page.evaluate(() => (window as any).frames);
  expect(a.share).toBeGreaterThan(0.05);
  expect(b.hash).toBe(a.hash);
  expect(framesB).toBe(framesA);
  await fixture(page, "setStatus('done')");
  await expect.poll(() => completed(page)).toBe(1);
  const c = await lit(page);
  expect(c.hash).not.toBe(a.hash);
  expect(await said(page)).toEqual(['Reading document', 'Finished reading']);
  expect(logs).toEqual([]);
});

test('restarts on a new image and stops everything on unmount', async ({ page }) => {
  const logs = await open(page);
  await page.waitForTimeout(1500);
  await fixture(page, "setSrc('blank')");
  await page.waitForTimeout(700);
  // The blank page has no words, so it sweeps.
  expect((await lit(page)).fullRows).toBeGreaterThan(10);
  await fixture(page, 'setShown(false)');
  await page.waitForTimeout(200);
  const f = await page.evaluate(() => (window as any).frames);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as any).frames)).toBe(f);
  expect(logs).toEqual([]);
});

test('fades out on error and leaves the page readable', async ({ page }) => {
  const logs = await open(page);
  await page.waitForTimeout(1200);
  await fixture(page, "setStatus('error')");
  await page.waitForTimeout(500);
  expect((await lit(page)).share).toBe(0);
  await expect(page.locator('img')).toBeVisible();
  expect(await completed(page)).toBe(0);
  expect(logs).toEqual([]);
});
