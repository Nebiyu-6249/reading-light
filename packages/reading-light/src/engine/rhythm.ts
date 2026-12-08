import type { Box, Word } from '../types';

/** A word with its place in the reading order. */
export type Placed = {
  box: Box;
  text?: string;
  line: number;
  block: number;
};

/** A placed word with its time on the page, in ms from the start of a pass. */
export type Timed = Placed & {
  start: number;
  dur: number;
  /** Time spent moving to the next word after this one is lit. */
  gap: number;
  /** Width to bridge to the next word on the same line, relative to the page width. 0 for none. */
  bridge: number;
};

export type Timeline = { items: Timed[]; total: number };

/** Words per second at speed 1. */
export const WORDS_PER_SECOND = 22;

// Pauses, in units of an average word.
const STEP = 0.15; // moving from one word to the next
const LINE_END = 1.1; // carrying the pen back to the start of the next line
const BLOCK_END = 3.6; // finishing a paragraph or a column

/**
 * Puts words in reading order with line and block indexes.
 * Detected words already have them. Words passed in by hand are taken in the order given,
 * and lines and blocks are worked out from where each word sits.
 */
export function place(words: readonly (Word & { line?: number; block?: number })[]): Placed[] {
  if (words.every((q) => typeof q.line === 'number' && typeof q.block === 'number')) {
    return words.map(({ text, line, block, ...box }) => ({ box, text, line: line!, block: block! }));
  }
  const out: Placed[] = [];
  let line = 0,
    block = 0,
    pitch = 0; // distance between lines in the current block
  let prev: Box | null = null,
    lineTop = 0;
  for (const { text, line: _l, block: _b, ...box } of words) {
    if (prev) {
      const mid = box.y + box.h / 2;
      const sameLine = mid > prev.y && mid < prev.y + prev.h && box.x > prev.x;
      if (!sameLine) {
        line++;
        const drop = box.y - lineTop;
        // A jump back up (a new column) or a drop well past the usual line spacing starts a new block.
        if (drop < -box.h * 0.5 || drop > (pitch ? pitch * 1.5 : box.h * 3.2)) {
          block++;
          pitch = 0;
        } else pitch = pitch ? Math.min(pitch, drop) : drop;
        lineTop = box.y;
      }
    } else lineTop = box.y;
    out.push({ box, text, line, block });
    prev = box;
  }
  return out;
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;

/**
 * Gives every word on a line the same band, so a stroke along the line keeps one height.
 * Word boxes differ in height (ascenders, descenders), but a hand holds the pen level.
 * Centers follow a straight fit through the line, so tilted pages still line up.
 */
export function level(words: readonly Placed[]): Placed[] {
  const out = words.slice();
  let i = 0;
  while (i < out.length) {
    let j = i;
    while (j < out.length && out[j]!.line === out[i]!.line) j++;
    const line = out.slice(i, j);
    const h = median(line.map((q) => q.box.h));
    const xs = line.map((q) => q.box.x + q.box.w / 2),
      ys = line.map((q) => q.box.y + q.box.h / 2);
    let slope = 0,
      mx = xs.reduce((s, v) => s + v, 0) / xs.length,
      my = ys.reduce((s, v) => s + v, 0) / ys.length;
    if (line.length >= 3) {
      let num = 0,
        den = 0;
      for (let k = 0; k < xs.length; k++) {
        num += (xs[k]! - mx) * (ys[k]! - my);
        den += (xs[k]! - mx) ** 2;
      }
      slope = den ? num / den : 0;
    } else my = median(ys);
    for (let k = 0; k < line.length; k++) {
      const q = line[k]!,
        cy = my + slope * (xs[k]! - mx);
      out[i + k] = { ...q, box: { ...q.box, y: cy - h / 2, h } };
    }
    i = j;
  }
  return out;
}

/** How long a word takes relative to an average one. Long words take longer. */
function weight(q: Placed, aspect: number): number {
  let chars: number;
  if (q.text) chars = [...q.text].length;
  else {
    // A letter is roughly half as wide as the padded box is tall.
    const wide = q.box.w * aspect,
      tall = q.box.h || 1e-6;
    chars = wide / (tall * 0.5);
  }
  return 0.45 + 0.11 * Math.min(16, Math.max(1, chars));
}

/**
 * Times every word so the pass reads at `speed` times WORDS_PER_SECOND on average,
 * with short pauses at line ends and longer ones at paragraph ends.
 * `aspect` is the page width divided by its height.
 */
export function timeline(words: readonly Placed[], aspect: number, speed: number): Timeline {
  const n = words.length;
  if (!n) return { items: [], total: 0 };
  const raw = words.map((q, i) => {
    const next = words[i + 1];
    const pause = !next ? 0 : next.block !== q.block ? BLOCK_END : next.line !== q.line ? LINE_END : STEP;
    return { w: weight(q, aspect), pause };
  });
  const units = raw.reduce((s, r) => s + r.w + r.pause, 0);
  const ms = (n * 1000) / (WORDS_PER_SECOND * Math.max(0.05, speed)) / units;
  let t = 0;
  const items = words.map((q, i) => {
    const { w, pause } = raw[i]!;
    const next = words[i + 1];
    let bridge = 0;
    if (next) {
      const space = next.box.x - (q.box.x + q.box.w);
      // The same row on the page, even when the detector split it into two lines (a heading
      // across a column gutter does that), so the stroke does not break in the middle of it.
      const sameRow =
        next.line === q.line ||
        Math.abs(next.box.y + next.box.h / 2 - (q.box.y + q.box.h / 2)) < Math.min(q.box.h, next.box.h) * 0.5;
      // Only bridge real spaces between words, never a jump across a gutter. Words that touch
      // get a bridge too, so the slanted ends of their strokes do not leave a notch.
      if (sameRow && space > -q.box.w && space * aspect < q.box.h * 1.4) bridge = Math.max(space, 1e-6);
    }
    const item: Timed = { ...q, start: t, dur: w * ms, gap: pause * ms, bridge };
    t += (w + pause) * ms;
    return item;
  });
  return { items, total: t };
}
