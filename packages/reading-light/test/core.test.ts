import { describe, expect, it } from 'vitest';
import { detectWords } from '../src/core';
import { detectPixelWords } from '../src/detect/detect-words';
import { blank, text } from './pages/synthetic';

describe('detectWords', () => {
  const page = blank(900, 1100);
  text(page, { columns: [{ x: 50, width: 380 }, { x: 470, width: 380 }], top: 70, lines: 32, seed: 4, angle: 0.03 });

  it('converts center pixel boxes to relative top-left boxes', () => {
    const px = detectPixelWords(page).words;
    const words = detectWords(page);
    expect(words).toHaveLength(px.length);
    words.forEach((q, i) => {
      const p = px[i]!;
      expect(q.x).toBeCloseTo((p.cx - p.w / 2) / 900, 10);
      expect(q.y).toBeCloseTo((p.cy - p.h / 2) / 1100, 10);
      expect(q.w).toBeCloseTo(p.w / 900, 10);
      expect(q.h).toBeCloseTo(p.h / 1100, 10);
      expect(q.angle).toBeCloseTo((p.angle * 180) / Math.PI, 10);
      expect(q.line).toBe(p.line);
      expect(q.block).toBe(p.block);
    });
  });

  it('keeps every box on the page', () => {
    for (const q of detectWords(page)) {
      expect(q.x).toBeGreaterThanOrEqual(-0.01);
      expect(q.y).toBeGreaterThanOrEqual(-0.01);
      expect(q.x + q.w).toBeLessThanOrEqual(1.01);
      expect(q.y + q.h).toBeLessThanOrEqual(1.01);
    }
  });

  it('reads the left column before the right one', () => {
    const words = detectWords(page);
    const firstRight = words.findIndex((q) => q.x > 0.5);
    expect(firstRight).toBeGreaterThan(0);
    expect(words.slice(firstRight).every((q) => q.x > 0.45)).toBe(true);
  });

  it('measures the tilt in degrees', () => {
    const [q] = detectWords(page);
    expect(q!.angle).toBeCloseTo((0.03 * 180) / Math.PI, 0);
  });

  it('returns nothing for an empty image', () => {
    expect(detectWords({ data: new Uint8ClampedArray(0), width: 0, height: 0 })).toEqual([]);
  });
});
