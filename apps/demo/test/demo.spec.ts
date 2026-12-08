import { expect, test } from '@playwright/test';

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

test('has a link preview image, a large Twitter card and a favicon', async ({ page, request }) => {
  await page.goto('/');
  const meta = (sel: string) => page.locator(sel).getAttribute('content');
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  expect(await meta('meta[property="og:image:width"]')).toBe('1200');
  expect(await meta('meta[property="og:image:height"]')).toBe('630');
  for (const sel of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    const path = new URL((await meta(sel))!).pathname;
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    const png = await res.body();
    // PNG header: width and height at bytes 16 and 20.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  }
  for (const rel of ['icon', 'apple-touch-icon']) {
    for (const href of await page.locator(`link[rel="${rel}"]`).evaluateAll((els) => els.map((e) => e.getAttribute('href')!))) {
      expect((await request.get(href)).status()).toBe(200);
    }
  }
});
