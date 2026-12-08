import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Reader } from '../src/engine/reader';
import type { Placed } from '../src/engine/rhythm';

// A fake clock and frame loop, and a canvas that records what is drawn.
let now = 0;
let frames: ((t: number) => void)[] = [];
const advance = (ms: number) => {
  const end = now + ms;
  while (now < end) {
    now = Math.min(end, now + 16);
    const run = frames;
    frames = [];
    for (const f of run) f(now);
  }
};

function fakeCanvas() {
  const calls = {
    strokes: 0,
    fills: [] as { alpha: number; strokes: number }[],
    rects: [] as { alpha: number; y: number; h: number }[],
  };
  let strokes = 0;
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    setTransform() {},
    clearRect() {
      calls.fills = [];
      calls.rects = [];
    },
    fillRect(_x: number, y: number, _w: number, h: number) {
      calls.rects.push({ alpha: ctx.globalAlpha, y, h });
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    beginPath() {
      strokes = 0;
    },
    moveTo() {
      strokes++;
    },
    lineTo() {},
    closePath() {},
    fill() {
      calls.fills.push({ alpha: ctx.globalAlpha, strokes });
    },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  return { canvas, calls };
}

const page: Placed[] = [];
for (let l = 0; l < 20; l++)
  for (let i = 0; i < 8; i++)
    page.push({ box: { x: 0.05 + i * 0.11, y: 0.05 + l * 0.04, w: 0.09, h: 0.02 }, line: l, block: l >> 2 });

beforeEach(() => {
  now = 0;
  frames = [];
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Reader', () => {
  it('lights words over time while reading', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.resize(600, 800, 1);
    reader.setStatus('reading');
    reader.setWords(page);
    advance(1000);
    const lit = calls.fills[0]!.strokes;
    expect(lit).toBeGreaterThan(14);
    expect(lit).toBeLessThan(30);
  });

  it('lights every remaining word within 400 ms of done, then reports once', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    const finished = vi.fn();
    reader.onFinished = finished;
    reader.resize(600, 800, 1);
    reader.setStatus('reading');
    reader.setWords(page);
    advance(1000);
    reader.setStatus('done');
    advance(400);
    const last = calls.fills[calls.fills.length - 1]!;
    expect(last.strokes).toBe(page.length);
    expect(last.alpha).toBeCloseTo(0.85, 5);
    return Promise.resolve().then(() => {
      expect(finished).toHaveBeenCalledTimes(1);
      advance(2000);
      expect(finished).toHaveBeenCalledTimes(1);
      expect(frames).toHaveLength(0); // the loop has stopped
    });
  });

  it('reads again, slower and fainter, if the first pass ends early', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.resize(600, 800, 1);
    reader.setWords(page);
    reader.setStatus('reading');
    const first = (page.length / 22) * 1000;
    advance(first + 500 + 1500); // first pass, hold, then well into the second
    const current = calls.fills[calls.fills.length - 1]!;
    expect(current.alpha).toBeLessThan(0.85 * 0.7);
    // The second pass covers fewer words in the same time.
    expect(current.strokes).toBeLessThan(1.5 * 22 * 0.75);
  });

  it('fades out on error and stops', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.resize(600, 800, 1);
    reader.setWords(page);
    reader.setStatus('reading');
    advance(800);
    reader.setStatus('error');
    advance(500);
    expect(calls.fills).toHaveLength(0);
    expect(frames).toHaveLength(0);
  });

  it('waits for words, then starts', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.resize(600, 800, 1);
    reader.setStatus('reading');
    advance(500);
    expect(calls.fills).toHaveLength(0);
    reader.setWords(page);
    advance(500);
    expect(calls.fills.length).toBeGreaterThan(0);
  });

  it('stops everything when destroyed', () => {
    const { canvas } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.resize(600, 800, 1);
    reader.setWords(page);
    reader.setStatus('reading');
    advance(100);
    reader.destroy();
    expect(frames).toHaveLength(0);
  });
});

describe('Reader without words', () => {
  it('sweeps down the page', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.resize(600, 800, 1);
    reader.setStatus('reading');
    reader.setWords([]);
    advance(500);
    const early = calls.rects[calls.rects.length - 1]!.y;
    advance(800);
    const later = calls.rects[calls.rects.length - 1]!.y;
    expect(later).toBeGreaterThan(early);
    expect(frames.length).toBe(1);
  });

  it('finishes the sweep within 400 ms of done, clears, and reports once', async () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    const finished = vi.fn();
    reader.onFinished = finished;
    reader.resize(600, 800, 1);
    reader.setStatus('reading');
    reader.setWords([]);
    advance(700);
    reader.setStatus('done');
    advance(420);
    await Promise.resolve();
    expect(finished).toHaveBeenCalledTimes(1);
    expect(calls.rects).toHaveLength(0);
    expect(frames).toHaveLength(0);
  });

  it('reports done even if it never started reading', async () => {
    const { canvas } = fakeCanvas();
    const reader = new Reader(canvas);
    const finished = vi.fn();
    reader.onFinished = finished;
    reader.resize(600, 800, 1);
    reader.setWords([]);
    reader.setStatus('done');
    advance(420);
    await Promise.resolve();
    expect(finished).toHaveBeenCalledTimes(1);
  });
});

describe('Reader with reduced motion', () => {
  it('shows one still picture while reading and asks for no frames', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.setOptions({ still: true });
    reader.resize(600, 800, 1);
    reader.setWords(page);
    reader.setStatus('reading');
    expect(frames).toHaveLength(0);
    expect(calls.fills).toHaveLength(1);
    expect(calls.fills[0]!.strokes).toBe(page.length);
    expect(calls.fills[0]!.alpha).toBeCloseTo(0.4 * 0.85, 5);
  });

  it('switches to fully lit on done and reports once, without moving', async () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    const finished = vi.fn();
    reader.onFinished = finished;
    reader.setOptions({ still: true });
    reader.resize(600, 800, 1);
    reader.setWords(page);
    reader.setStatus('reading');
    reader.setStatus('done');
    expect(frames).toHaveLength(0);
    expect(calls.fills[0]!.alpha).toBeCloseTo(0.85, 5);
    await Promise.resolve();
    expect(finished).toHaveBeenCalledTimes(1);
    reader.setOptions({ color: 'red' });
    await Promise.resolve();
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it('shows a still wash when there are no words', () => {
    const { canvas, calls } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.setOptions({ still: true });
    reader.resize(600, 800, 1);
    reader.setWords([]);
    reader.setStatus('reading');
    expect(frames).toHaveLength(0);
    expect(calls.rects).toEqual([{ alpha: expect.closeTo(0.2, 5), y: 0, h: 800 }]);
  });

  it('stops moving when the setting turns on mid-read', () => {
    const { canvas } = fakeCanvas();
    const reader = new Reader(canvas);
    reader.resize(600, 800, 1);
    reader.setWords(page);
    reader.setStatus('reading');
    advance(300);
    expect(frames).toHaveLength(1);
    reader.setOptions({ still: true });
    expect(frames).toHaveLength(0);
  });
});
