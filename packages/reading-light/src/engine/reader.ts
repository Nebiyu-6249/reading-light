import type { Box, Look, Status } from '../types';
import { drawInk, drawInkMarks, drawSpotlight } from './looks';
import { drawMarker, drawMarks } from './marker';
import { drawSweep } from './sweep';
import { timeline, type Placed, type Timed } from './rhythm';

/** One pass over the page. Passes after the first are slower and fainter. */
export type Pass = {
  items: Timed[];
  total: number;
  t0: number;
  alpha: Fade;
  /** Set when the page has no words: where the plain sweep is, 0 to 1. */
  sweep?: Fade;
};

/** A value easing from `from` to `to` over `dur` ms starting at `t0`. */
export type Fade = { from: number; to: number; t0: number; dur: number };

export type Frame = {
  ctx: CanvasRenderingContext2D;
  /** Canvas size in CSS pixels. */
  width: number;
  height: number;
  color: string;
  now: number;
};

export type ReaderOptions = {
  look: Look;
  color: string;
  speed: number;
  /** Reduced motion: nothing moves, states switch in place. */
  still: boolean;
};

/** A pass that ends early is followed by one at this share of the speed. */
const SLOWER = [1, 0.7, 0.55, 0.45];
const FAINTER = [1, 0.6, 0.45, 0.38];
const PASS_HOLD = 500; // ms the finished page stays lit before the next pass
const PASS_FADE = 700;
const FINISH = 400; // every remaining word is lit within this
const ERROR_FADE = 350;
/** Each found field is marked over MARK ms, one every STAGGER ms, once the page is lit. */
export const MARK = 260;
export const STAGGER = 110;
const SWEEP = 2600; // ms for one sweep down the page at speed 1
const STILL_READING = 0.4; // how strongly words are lit while reading, when nothing may move

export const DEFAULT_COLOR = '#ffd60a';
/** Ink is a pen line, so it defaults to ink, not to a highlighter yellow. */
export const INK_COLOR = '#24408e';

const LOOKS = {
  marker: { draw: drawMarker, marks: drawMarks, done: 1 },
  ink: { draw: drawInk, marks: drawInkMarks, done: 1 },
  // The spotlight's veil lifts when reading is done.
  spotlight: { draw: drawSpotlight, marks: drawMarks, done: 0 },
};

const value = (f: Fade, now: number): number => {
  if (f.dur <= 0 || now >= f.t0 + f.dur) return f.to;
  if (now <= f.t0) return f.from;
  const p = (now - f.t0) / f.dur;
  return f.from + (f.to - f.from) * (1 - (1 - p) * (1 - p));
};

const still = (v: number): Fade => ({ from: v, to: v, t0: 0, dur: 0 });

/**
 * Draws the light over a page. Framework free: the React component only feeds it
 * words, a status and a size, and it runs its own animation frames.
 */
export class Reader {
  private ctx: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private words: Placed[] | null = null;
  private status: Status = 'idle';
  private passes: Pass[] = [];
  private count = 0; // passes started since the last reset
  private raf = 0;
  private finishAt = 0;
  private reported = false; // onFinished has been called for the current done
  private marks: Box[][] = []; // where each found field is on the page
  private litAt = 0; // when the page was fully lit after done; 0 when not done
  private opts: ReaderOptions = { look: 'marker', color: DEFAULT_COLOR, speed: 1, still: false };

  /** Called once when the page is fully lit after done. Marks then start drawing. */
  onFinished: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d');
  }

  setOptions(opts: Partial<ReaderOptions>): void {
    const still = this.opts.still;
    Object.assign(this.opts, opts);
    if (this.opts.still !== still && this.words) this.apply(this.status, true);
    else this.paint();
  }

  /** Size of the page on screen, in CSS pixels. */
  resize(width: number, height: number, dpr: number): void {
    if (width === this.width && height === this.height && dpr === this.dpr) return;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.paint();
  }

  /** Forgets the page. Call when the image changes. */
  reset(): void {
    this.words = null;
    this.passes = [];
    this.count = 0;
    this.finishAt = 0;
    this.stop();
    this.clear();
  }

  /** Boxes of the fields found on the page, one list per field. Drawn after done. */
  setMarks(marks: Box[][]): void {
    this.marks = marks;
    this.paint();
  }

  setWords(words: Placed[]): void {
    this.words = words;
    this.passes = [];
    this.count = 0;
    this.reported = false;
    this.apply(this.status, true);
  }

  setStatus(status: Status): void {
    if (status === this.status) return;
    this.apply(status, false);
  }

  destroy(): void {
    this.stop();
    this.onFinished = null;
    this.words = null;
    this.passes = [];
  }

  private apply(status: Status, fresh: boolean): void {
    const prev = this.status;
    this.status = status;
    const now = performance.now();
    if (status !== 'done') {
      this.reported = false;
      this.litAt = 0;
    }
    if (status === 'idle') {
      this.passes = [];
      this.count = 0;
      this.finishAt = 0;
      this.stop();
      this.clear();
      return;
    }
    if (!this.words) return; // waits for setWords
    if (this.opts.still) return this.applyStill(status);
    if (status === 'reading') {
      if (fresh || prev !== 'reading' || !this.passes.length) {
        this.passes = [];
        this.count = 0;
        this.finishAt = 0;
        this.startPass(now);
      }
    } else if (status === 'done') {
      if (fresh || prev !== 'done') this.finish(now);
    } else if (status === 'error') {
      for (const p of this.passes) p.alpha = { from: value(p.alpha, now), to: 0, t0: now, dur: ERROR_FADE };
      this.finishAt = 0;
    }
    this.start();
  }

  /** Reduced motion: each status is one still picture. */
  private applyStill(status: Status): void {
    this.stop();
    this.passes = [];
    this.finishAt = 0;
    const words = this.words!;
    if (status === 'reading' || status === 'done') {
      const alpha = still(status === 'done' ? LOOKS[this.opts.look].done : STILL_READING);
      if (words.length) {
        const { items } = timeline(words, this.aspect(), 1);
        this.passes.push({ items, total: 0, t0: -Infinity, alpha });
      } else if (status === 'reading') {
        this.passes.push({ items: [], total: 0, t0: -Infinity, alpha, sweep: still(-1) });
      }
    }
    if (status === 'done') {
      this.litAt = -Infinity; // marks appear whole
      this.report();
    }
    this.paint();
  }

  private report(): void {
    if (this.reported) return;
    this.reported = true;
    const done = this.onFinished;
    if (done) queueMicrotask(done);
  }

  private startPass(now: number): void {
    const k = Math.min(this.count, SLOWER.length - 1);
    const speed = this.opts.speed * SLOWER[k]!;
    this.count++;
    if (!this.words!.length) {
      const total = SWEEP / Math.max(0.05, speed);
      this.passes.push({ items: [], total, t0: now, alpha: still(FAINTER[k]!), sweep: { from: 0, to: 1, t0: now, dur: total } });
      return;
    }
    const { items, total } = timeline(this.words!, this.aspect(), speed);
    this.passes.push({ items, total, t0: now, alpha: still(FAINTER[k]!) });
  }

  /** Lights every remaining word within FINISH ms, then reports done. */
  private finish(now: number): void {
    this.finishAt = this.litAt = now + FINISH;
    let pass = this.passes[this.passes.length - 1];
    if (!this.words!.length) {
      // No words: the sweep runs to the bottom and fades. Nothing stays lit.
      if (pass?.sweep && pass.alpha.to !== 0) {
        pass.sweep = { from: value(pass.sweep, now), to: 1, t0: now, dur: FINISH };
        pass.alpha = { from: value(pass.alpha, now), to: 0, t0: now, dur: FINISH };
      }
      return;
    }
    if (!pass || pass.alpha.to === 0) {
      const { items } = timeline(this.words!, this.aspect(), 1);
      pass = { items, total: 0, t0: now, alpha: still(1) };
      for (const q of items) q.start = q.dur = q.gap = Infinity;
      this.passes.push(pass);
    }
    // Earlier passes that are still fading keep fading.
    const t = now - pass.t0;
    const left = pass.items.filter((q) => q.start + q.dur + q.gap > t);
    const span = FINISH * 0.7,
      each = FINISH - span;
    left.forEach((q, i) => {
      const lit = q.start <= t ? Math.min(1, (t - q.start) / q.dur) : 0;
      // A word that is half lit carries on from where it is.
      // Stroke and bridge both end inside the FINISH window.
      q.dur = q.bridge ? each * 0.6 : each;
      q.gap = q.bridge ? each * 0.4 : 0;
      q.start = t + (i / Math.max(1, left.length)) * span - lit * q.dur;
    });
    pass.total = t + FINISH;
    pass.alpha = { from: value(pass.alpha, now), to: LOOKS[this.opts.look].done, t0: now, dur: FINISH };
  }

  private aspect(): number {
    return this.height ? this.width / this.height : 0.75;
  }

  private start(): void {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  private stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private tick = (now: number): void => {
    this.raf = 0;
    const busy = this.step(now);
    this.paint(now);
    if (busy) this.raf = requestAnimationFrame(this.tick);
  };

  /** Moves the state forward. Returns whether another frame is needed. */
  private step(now: number): boolean {
    // Drop passes that have faded out.
    this.passes = this.passes.filter((p) => !(p.alpha.to === 0 && now >= p.alpha.t0 + p.alpha.dur));
    if (this.status === 'reading') {
      const last = this.passes[this.passes.length - 1];
      if (last && last.alpha.to !== 0 && now >= last.t0 + last.total + PASS_HOLD) {
        last.alpha = { from: value(last.alpha, now), to: 0, t0: now, dur: PASS_FADE };
        this.startPass(now);
      }
      return this.passes.length > 0;
    }
    if (this.status === 'done') {
      if (this.finishAt && now >= this.finishAt) {
        this.finishAt = 0;
        this.report();
      }
      const marking = this.marks.length > 0 && now < this.litAt + MARK + (this.marks.length - 1) * STAGGER;
      return this.finishAt > 0 || marking || this.passes.some((p) => p.alpha.to === 0);
    }
    return this.passes.length > 0;
  }

  private clear(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Draws the current state. Safe to call at any time. */
  private paint(now = performance.now()): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.clear();
    if (!this.width) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const frame: Frame = { ctx, width: this.width, height: this.height, color: this.opts.color, now };
    const look = LOOKS[this.opts.look] ?? LOOKS.marker;
    for (const pass of this.passes) {
      const alpha = value(pass.alpha, now);
      if (alpha <= 0.001) continue;
      if (pass.sweep) drawSweep(frame, value(pass.sweep, now), alpha, pass.sweep.from < 0);
      else look.draw(frame, pass.items, now - pass.t0, alpha);
    }
    if (this.status === 'done' && this.litAt && this.marks.length)
      look.marks(frame, this.marks, now - this.litAt, MARK, STAGGER);
  }
}
