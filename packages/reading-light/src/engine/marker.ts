import type { Frame } from './reader';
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
    const { x, y, w, h, angle = 0 } = q.box;
    const bw = w * W,
      bh = h * H,
      slant = bh * 0.14,
      // The bridge runs past the next word's slanted start, so a line reads as one stroke.
      len = p * bw + reach * (q.bridge * W + slant);
    if (len <= 0.5) continue;
    const cx = x * W + bw / 2,
      cy = y * H + bh / 2,
      a = (angle * Math.PI) / 180,
      cos = Math.cos(a),
      sin = Math.sin(a);
    // Stroke in the word's own frame, from its left edge, a little inside the padded box.
    const top = bh * (0.1 + wobble(q.line) * 0.04),
      bottom = bh * (0.95 + wobble(q.line + 7) * 0.03),
      tip = Math.min(slant, len / 2);
    const pts = [
      [tip, top],
      [len, top],
      [len - tip, bottom],
      [0, bottom],
    ];
    for (let k = 0; k < 4; k++) {
      const lx = pts[k]![0]! - bw / 2,
        ly = pts[k]![1]! - bh / 2,
        px = cx + lx * cos - ly * sin,
        py = cy + lx * sin + ly * cos;
      if (k) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    any = true;
  }
  if (!any) return;
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
}
