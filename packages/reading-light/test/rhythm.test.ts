import { describe, expect, it } from 'vitest';
import { level, place, timeline, WORDS_PER_SECOND, type Placed } from '../src/engine/rhythm';

const word = (x: number, y: number, w: number, line: number, block: number, text?: string): Placed => ({
  box: { x, y, w, h: 0.02 },
  line,
  block,
  text,
});

// Two paragraphs, three lines each, five words a line.
const page: Placed[] = [];
for (let b = 0; b < 2; b++)
  for (let l = 0; l < 3; l++)
    for (let i = 0; i < 5; i++) page.push(word(0.1 + i * 0.13, 0.1 + b * 0.2 + l * 0.04, 0.12, b * 3 + l, b));

describe('timeline', () => {
  it('reads at about 22 words a second at speed 1', () => {
    const { total } = timeline(page, 0.75, 1);
    expect(total).toBeCloseTo((page.length / WORDS_PER_SECOND) * 1000, 3);
  });

  it('scales with speed', () => {
    expect(timeline(page, 0.75, 2).total).toBeCloseTo(timeline(page, 0.75, 1).total / 2, 3);
  });

  it('gives long words more time', () => {
    const words = [word(0.1, 0.1, 0.05, 0, 0), word(0.2, 0.1, 0.3, 0, 0), word(0.6, 0.1, 0.05, 0, 0)];
    const { items } = timeline(words, 0.75, 1);
    expect(items[1]!.dur).toBeGreaterThan(items[0]!.dur * 1.5);
  });

  it('uses text length when it has it', () => {
    const words = [word(0.1, 0.1, 0.1, 0, 0, 'a'), word(0.2, 0.1, 0.1, 0, 0, 'extraordinary')];
    const { items } = timeline(words, 0.75, 1);
    expect(items[1]!.dur).toBeGreaterThan(items[0]!.dur * 2);
  });

  it('pauses at line ends, and longer at paragraph ends', () => {
    const { items } = timeline(page, 0.75, 1);
    const within = items[1]!.gap,
      lineEnd = items[4]!.gap,
      paraEnd = items[14]!.gap;
    expect(lineEnd).toBeGreaterThan(within * 4);
    expect(paraEnd).toBeGreaterThan(lineEnd * 2);
  });

  it('keeps words in time order', () => {
    const { items } = timeline(page, 0.75, 1);
    for (let i = 1; i < items.length; i++) expect(items[i]!.start).toBeGreaterThan(items[i - 1]!.start);
  });

  it('bridges spaces on a line, never across lines or gutters', () => {
    const { items } = timeline(page, 0.75, 1);
    expect(items[0]!.bridge).toBeCloseTo(0.01, 6);
    expect(items[4]!.bridge).toBe(0);
    const gutter = timeline([word(0.1, 0.1, 0.1, 0, 0), word(0.6, 0.1, 0.1, 0, 0)], 0.75, 1);
    expect(gutter.items[0]!.bridge).toBe(0);
  });

  it('bridges a row the detector split into two lines, and words that touch', () => {
    // A heading across a column gutter: same row, two line indexes, a normal word space.
    const split = timeline([word(0.1, 0.1, 0.38, 0, 0), word(0.5, 0.1, 0.3, 1, 0)], 0.75, 1);
    expect(split.items[0]!.bridge).toBeCloseTo(0.02, 6);
    const touching = timeline([word(0.1, 0.1, 0.1, 0, 0), word(0.2, 0.1, 0.1, 0, 0)], 0.75, 1);
    expect(touching.items[0]!.bridge).toBeGreaterThan(0);
    // The next line down is never bridged, even when it starts right after.
    const below = timeline([word(0.1, 0.1, 0.38, 0, 0), word(0.5, 0.14, 0.3, 1, 0)], 0.75, 1);
    expect(below.items[0]!.bridge).toBe(0);
  });

  it('handles an empty page', () => {
    expect(timeline([], 1, 1)).toEqual({ items: [], total: 0 });
  });
});

describe('place', () => {
  it('works out lines and paragraphs for words passed by hand', () => {
    const boxes = page.map((q) => q.box);
    const placed = place(boxes);
    expect(placed.map((q) => q.line)).toEqual(page.map((q) => q.line));
    expect(placed.map((q) => q.block)).toEqual(page.map((q) => q.block));
  });

  it('starts a new block when the text jumps up to a new column', () => {
    const placed = place([
      { x: 0.1, y: 0.5, w: 0.1, h: 0.02 },
      { x: 0.1, y: 0.54, w: 0.1, h: 0.02 },
      { x: 0.6, y: 0.1, w: 0.1, h: 0.02 },
    ]);
    expect(placed.map((q) => q.block)).toEqual([0, 0, 1]);
  });

  it('keeps line and block from the detector', () => {
    const placed = place([{ x: 0, y: 0, w: 0.1, h: 0.1, line: 3, block: 2, text: 'hi' }]);
    expect(placed[0]).toEqual({ box: { x: 0, y: 0, w: 0.1, h: 0.1 }, text: 'hi', line: 3, block: 2 });
  });
});

describe('level', () => {
  it('gives a line one height, centered on a straight fit', () => {
    const line: Placed[] = [
      { box: { x: 0.1, y: 0.1, w: 0.1, h: 0.02 }, line: 0, block: 0 },
      { box: { x: 0.25, y: 0.1, w: 0.1, h: 0.03 }, line: 0, block: 0 }, // descender
      { box: { x: 0.4, y: 0.095, w: 0.1, h: 0.025 }, line: 0, block: 0 }, // ascender
      { box: { x: 0.1, y: 0.2, w: 0.1, h: 0.02 }, line: 1, block: 0 },
    ];
    const out = level(line);
    expect(new Set(out.slice(0, 3).map((q) => q.box.h)).size).toBe(1);
    expect(out[0]!.box.h).toBe(0.025);
    expect(out[3]!.box).toEqual(line[3]!.box);
  });

  it('follows a tilted line', () => {
    const tilted: Placed[] = [0, 1, 2, 3].map((k) => ({
      box: { x: 0.1 + k * 0.2, y: 0.1 + k * 0.01, w: 0.15, h: 0.02 },
      line: 0,
      block: 0,
    }));
    const out = level(tilted);
    out.forEach((q, k) => expect(q.box.y).toBeCloseTo(tilted[k]!.box.y, 10));
  });
});
