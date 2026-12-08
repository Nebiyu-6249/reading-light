import { expect, test } from '@playwright/test';

const SITE = 'https://reading-light-ochre.vercel.app';

for (const width of [360, 390]) {
  test(`fits a ${width} px wide phone without scrolling sideways`, async ({ page }) => {
    const logs: string[] = [];
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(m.text()));
    page.on('pageerror', (e) => logs.push(e.message));
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.locator('figure img').waitFor();
    await page.waitForTimeout(500);
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(scroll).toBe(client);
    // The page image fills the width it has, less the margins.
    const img = (await page.locator('figure img').boundingBox())!;
    expect(img.x).toBeGreaterThanOrEqual(0);
    expect(img.x + img.width).toBeLessThanOrEqual(width);
    expect(logs).toEqual([]);
  });
}

test('has a link preview image, a large Twitter card and a favicon', async ({ page }) => {
  await page.goto('/');
  const meta = (sel: string) => page.locator(sel).getAttribute('content');
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  expect(await meta('meta[property="og:image:width"]')).toBe('1200');
  expect(await meta('meta[property="og:image:height"]')).toBe('630');
  for (const sel of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    // The tag must point at the production site, and the image must be there.
    const url = new URL((await meta(sel))!);
    expect(url.origin).toBe(SITE);
    const size = await page.evaluate(async (path) => {
      const res = await fetch(path);
      const png = new DataView(await res.arrayBuffer());
      // PNG header: width and height at bytes 16 and 20.
      return [res.status, png.getUint32(16), png.getUint32(20)];
    }, url.pathname + url.search);
    expect(size).toEqual([200, 1200, 630]);
  }
  for (const rel of ['icon', 'apple-touch-icon']) {
    for (const href of await page.locator(`link[rel="${rel}"]`).evaluateAll((els) => els.map((e) => e.getAttribute('href')!))) {
      expect(await page.evaluate(async (h) => (await fetch(h)).status, href)).toBe(200);
    }
  }
});
