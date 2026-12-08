import type { Box } from '../types';
import type { Frame } from './reader';
import type { Timed } from './rhythm';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Where the reader is: the point on the page the pen has reached at time t, or null before and after. */
function pen(items: readonly Timed[], t: number, W: number, H: number) {
  let i = -1;
  while (i + 1 < items.length && items[i + 1]!.start <= t) i++;
  const q = items[i];
  if (!q) return null;
  const into = t - q.start;
  if (into > q.dur + q.gap) return null; // past the last word
  const at = (b: Box, p: number) => {
    const a = ((b.angle ?? 0) * Math.PI) / 180,
      lx = (p - 0.5) * b.w * W;
    return {
      x: (b.x + b.w / 2) * W + lx * Math.cos(a),
      y: (b.y + b.h / 2) * H + lx * Math.sin(a),
      h: b.h * H,
    };
  };
  if (into <= q.dur) return at(q.box, clamp01(into / q.dur));
  // Between words: glide from the end of this one to the start of the next.
  const a = at(q.box, 1),
    next = items[i + 1];
  if (!next) return a;
  const b = at(next.box, 0),
    k = clamp01((into - q.dur) / q.gap);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, h: a.h + (b.h - a.h) * k };
}

/**
 * Spotlight: the page dims, and a soft pool of light follows the reader.
 * The veil is `alpha` strong; once the pass is over only the veil stays.
 */
export function drawSpotlight(frame: Frame, items: readonly Timed[], t: number, alpha: number): void {
  const { ctx, width: W, height: H, color } = frame;
  ctx.globalAlpha = alpha * 0.2;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  const p = pen(items, t, W, H);
  if (!p) return;
  const rx = Math.max(p.h * 7, 90),
    ry = p.h * 2.4;
  // A circle of light, squashed into a wide ellipse along the line.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(rx / ry, 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
  g.addColorStop(0, '#000');
  g.addColorStop(0.55, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = g;
  ctx.fillRect(-ry, -ry, ry * 2, ry * 2);
  // Warm the pool with the light's color.
  ctx.globalCompositeOperation = 'source-over';
  const tint = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
  tint.addColorStop(0, color);
  tint.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = alpha * 0.7;
  ctx.fillStyle = tint;
  ctx.fillRect(-ry, -ry, ry * 2, ry * 2);
  ctx.restore();
}

// Small, stable wobble per index, so lines look drawn by hand.
const wobble = (i: number) => {
  const s = Math.sin(i * 78.233) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

/** Ink: a pen line under each word as it is read, joined along the line. */
export function drawInk(frame: Frame, items: readonly Timed[], t: number, alpha: number): void {
  const { ctx, width: W, height: H, color } = frame;
  ctx.beginPath();
  let width = 0;
  for (let i = 0; i < items.length; i++) {
    const q = items[i]!;
    if (t < q.start) break;
    const p = clamp01((t - q.start) / q.dur),
      reach = q.bridge && q.gap > 0 ? clamp01((t - q.start - q.dur) / q.gap) : 0;
    const { x, y, w, h, angle = 0 } = q.box;
    const len = p * w * W + reach * q.bridge * W;
    if (len <= 0.5) continue;
    const a = (angle * Math.PI) / 180,
      cos = Math.cos(a),
      sin = Math.sin(a),
      bh = h * H,
      // Along the bottom of the line band, which sits just under the descenders.
      ox = x * W + (w * W) / 2,
      oy = y * H + bh / 2,
      lx0 = -(w * W) / 2,
      ly = bh * (0.56 + wobble(q.line) * 0.04),
      sag = bh * 0.05 * wobble(i);
    const pt = (lx: number, dy: number): [number, number] => [ox + lx * cos - (ly + dy) * sin, oy + lx * sin + (ly + dy) * cos];
    ctx.moveTo(...pt(lx0, 0));
    ctx.quadraticCurveTo(...pt(lx0 + len / 2, sag), ...pt(lx0 + len, 0));
    width = Math.max(width, Math.max(1.2, bh * 0.07));
  }
  if (!width) return;
  ctx.globalAlpha = alpha * 0.9;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Circles each found field in ink, in one loop that overshoots its start a little, as a hand does. */
export function drawInkMarks(frame: Frame, marks: readonly (readonly Box[])[], t: number, dur: number, stagger: number): void {
  const { ctx, width: W, height: H, color } = frame;
  ctx.beginPath();
  let width = 0;
  marks.forEach((boxes, j) => {
    const p = clamp01((t - j * stagger) / dur);
    if (!p || !boxes.length) return;
    const x0 = Math.min(...boxes.map((b) => b.x)) * W,
      x1 = Math.max(...boxes.map((b) => b.x + b.w)) * W,
      y0 = Math.min(...boxes.map((b) => b.y)) * H,
      y1 = Math.max(...boxes.map((b) => b.y + b.h)) * H;
    const rx = (x1 - x0) / 2 + (y1 - y0) * 0.35,
      ry = (y1 - y0) * 0.72,
      cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2,
      rot = ((boxes[0]!.angle ?? 0) * Math.PI) / 180 - 0.02,
      start = -2.6 + wobble(j) * 0.4,
      ex = rx * Math.cos(start),
      ey = ry * Math.sin(start);
    ctx.moveTo(cx + ex * Math.cos(rot) - ey * Math.sin(rot), cy + ex * Math.sin(rot) + ey * Math.cos(rot));
    ctx.ellipse(cx, cy, rx, ry, rot, start, start + p * Math.PI * 2.15);
    width = Math.max(width, Math.max(1.5, (y1 - y0) * 0.07));
  });
  if (!width) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}
