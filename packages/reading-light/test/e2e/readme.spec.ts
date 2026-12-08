import { expect, test } from '@playwright/test';

// The README example, run as written. The value must start where it is printed on the page,
// travel to the input, and only then show there.
for (const via of ['gemini', 'textract'] as const) {
  test(`README example: the value travels from the page to the input (${via} box)`, async ({ page }) => {
    const logs: string[] = [];
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(m.text()));
    page.on('pageerror', (e) => logs.push(e.message));
    await page.addInitScript(() => {
      (window as any).flights = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        (window as any).flights.push({ text: this.textContent, keyframes });
        return animate.call(this, keyframes, options);
      };
    });
    await page.goto('/readme.html');
    await page.locator('img').waitFor();
    await page.waitForTimeout(1500);
    const input = page.locator('input');
    await expect(input).toHaveValue('');
    await page.evaluate((v) => window.answer(v), via);
    await page.waitForTimeout(500);
    // Still in flight: the input is empty.
    await expect(input).toHaveValue('');
    await expect(page.getByRole('status')).toHaveText('Finished reading');
    await expect(input).toHaveValue('The lamp at the end of the desk', { timeout: 3000 });

    const flights: { text: string; keyframes: Keyframe[] }[] = await page.evaluate(() => (window as any).flights);
    expect(flights).toHaveLength(1);
    const { keyframes } = flights[0]!;
    // A flight, not a fade in place: it starts somewhere else than it ends.
    expect(keyframes[0]!.transform).not.toBe(keyframes[keyframes.length - 1]!.transform);
    const [, x, y] = /translate\(([\d.-]+)px,([\d.-]+)px\)/.exec(String(keyframes[0]!.transform))!.map(Number);
    const img = (await page.locator('img').boundingBox())!;
    // It starts on the printed title: 8.5% in from the left, 8.5 to 13.5% down.
    expect(Math.abs(x! - (img.x + 0.085 * img.width))).toBeLessThan(3);
    expect(y!).toBeGreaterThan(img.y + 0.08 * img.height);
    expect(y!).toBeLessThan(img.y + 0.14 * img.height);
    expect(logs).toEqual([]);
  });
}
