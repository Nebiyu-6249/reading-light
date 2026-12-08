import type { Frame } from './reader';

/**
 * The plain sweep, for pages with no words to follow: a soft band moves down the page and
 * leaves a faint tint over what it has passed. No hard edge, no glow.
 * `pos` runs from 0 (band above the page) to 1 (band below it). `wash` tints the whole page, still.
 */
export function drawSweep(frame: Frame, pos: number, alpha: number, wash = false): void {
  const { ctx, width: W, height: H, color } = frame;
  ctx.fillStyle = color;
  if (wash) {
    ctx.globalAlpha = alpha * 0.5;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    return;
  }
  const band = H * 0.16,
    y = -band / 2 + pos * (H + band);
  // The tint runs under the top half of the band, so there is no light seam between them.
  const top = Math.max(0, y);
  if (top > 0) {
    ctx.globalAlpha = alpha * 0.1;
    ctx.fillRect(0, 0, W, top);
  }
  const g = ctx.createLinearGradient(0, y - band / 2, 0, y + band / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.globalAlpha = alpha * 0.4;
  ctx.fillRect(0, y - band / 2, W, band);
  ctx.globalAlpha = 1;
}
