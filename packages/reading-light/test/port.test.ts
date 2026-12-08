import { describe, expect, it } from 'vitest';
import { detectPixelWords } from '../src/detect/detect-words';
// @ts-expect-error The tested original has no types.
import { detectWords as original } from './reference/detect-words.js';
import { blank, text } from './pages/synthetic';

const pages = {
  'one column': () => {
    const p = blank(800, 1000);
    text(p, { columns: [{ x: 60, width: 680 }], top: 60, lines: 30 });
    return p;
  },
  'two columns': () => {
    const p = blank(900, 1100);
    text(p, { columns: [{ x: 50, width: 380 }, { x: 470, width: 380 }], top: 70, lines: 32, seed: 4 });
    return p;
  },
  tilted: () => {
    const p = blank(900, 1000);
    text(p, { columns: [{ x: 80, width: 700 }], top: 90, lines: 26, angle: 0.06, seed: 9 });
    return p;
  },
  'large, scaled down': () => {
    const p = blank(1800, 2200);
    text(p, { columns: [{ x: 120, width: 1500 }], top: 150, lines: 40, size: 20, seed: 2 });
    return p;
  },
  'dark screen': () => {
    const p = blank(800, 600, 24);
    // Light text: draw dark text, then invert.
    text(p, { columns: [{ x: 50, width: 700 }], top: 50, lines: 18, seed: 5 });
    for (let i = 0; i < p.data.length; i += 4) {
      if (p.data[i]! < 40 && p.data[i + 1]! < 40) p.data[i] = p.data[i + 1] = p.data[i + 2] = 230;
    }
    return p;
  },
  blank: () => blank(800, 1000),
};

describe('TypeScript port', () => {
  for (const [name, draw] of Object.entries(pages)) {
    it(`matches the original exactly: ${name}`, () => {
      const page = draw();
      const ported = detectPixelWords(page);
      const reference = original(page);
      expect(ported).toEqual(reference);
    });
  }

  it('finds the words on a plain page', () => {
    const p = blank(800, 1000);
    const drawn = text(p, { columns: [{ x: 60, width: 680 }], top: 60, lines: 30 });
    const found = detectPixelWords(p).words.length;
    expect(found).toBeGreaterThan(drawn * 0.95);
    expect(found).toBeLessThan(drawn * 1.05);
  });

  it('finds nothing on a blank page', () => {
    expect(detectPixelWords(blank(800, 1000)).words).toEqual([]);
  });
});
