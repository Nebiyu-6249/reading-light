import type { Frame } from './reader';
import type { Box } from '../types';
import type { Timed } from './rhythm';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// The pen speeds up into a word and slows at its end, like a hand does.
const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2) * 0.35 + p * 0.65;

// Small, stable wobble per word so the strokes do not look ruled.
const wobble = (i: number) => {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

/**
 * Adds one highlighter stroke to the current path: `len` pixels along the box from its left edge,
 * in the box's own rotated frame, with slanted chisel-tip ends.
 */
export function addStroke(ctx: CanvasRenderingContext2D, box: Box, len: number, W: number, H: number, line: number, pad = 0): void {
  const { x, y, w, h, angle = 0 } = box;
  const bw = w * W,
    bh = h * H,
    cx = x * W + bw / 2,
    cy = y * H + bh / 2,
    a = (angle * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  const top = bh * (0.1 + wobble(line) * 0.04) - pad,
    bottom = bh * (0.95 + wobble(line + 7) * 0.03) + pad,
    tip = Math.min(bh * 0.14, len / 2),
    left = -pad;
  const pts = [left + tip, top, left + len, top, left + len - tip, bottom, left, bottom];
  for (let k = 0; k < 8; k += 2) {
    const lx = pts[k]! - bw / 2,
      ly = pts[k + 1]! - bh / 2,
      px = cx + lx * cos - ly * sin,
      py = cy + lx * sin + ly * cos;
    if (k) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

/**
 * Marker: a highlighter stroke that follows each word in turn and stays.
 * Every lit word goes into one path, so a frame costs one fill per pass.
 */
export function drawMarker(frame: Frame, items: readonly Timed[], t: number, alpha: number): void {
  const { ctx, width: W, height: H, color } = frame;
  ctx.beginPath();
  let any = false;
  for (let i = 0; i < items.length; i++) {
    const q = items[i]!;
    if (t < q.start) break; // items are in time order
    const p = ease(clamp01((t - q.start) / q.dur));
    const reach = q.bridge && q.gap > 0 ? clamp01((t - q.start - q.dur) / q.gap) : 0;
    const bw = q.box.w * W,
      // The bridge runs past the next word's slanted start, so a line reads as one stroke.
      len = p * bw + reach * (q.bridge * W + q.box.h * H * 0.14);
    if (len <= 0.5) continue;
    addStroke(ctx, q.box, len, W, H, q.line);
    any = true;
  }
  if (!any) return;
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * Marks found fields with a second stroke over the first, as a person goes over the
 * important part twice. Multiplied over the first, it shows deeper in the same color.
 * `t` is ms since the page was fully lit; field j starts at j * stagger and takes `dur`.
 */
export function drawMarks(frame: Frame, marks: readonly (readonly Box[])[], t: number, dur: number, stagger: number): void {
  const { ctx, width: W, height: H, color } = frame;
  ctx.beginPath();
  let any = false;
  marks.forEach((boxes, j) => {
    const p = ease(clamp01((t - j * stagger) / dur));
    if (p <= 0) return;
    for (const box of boxes) {
      const pad = box.h * H * 0.06;
      addStroke(ctx, box, p * (box.w * W + pad * 2), W, H, j + 3, pad);
      any = true;
    }
  });
  if (!any) return;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
}
