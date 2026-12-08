import { detectWords } from './core';
import type { DetectedWord } from './types';

const MAX_SIDE = 1100;

/** Hands control back to the browser so the page stays responsive. */
const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Loads an image and finds its words. Resolves to an empty list when the image
 * cannot be read (it failed to load, or the browser blocks pixel access), so the
 * caller can fall back without an error.
 */
export async function findWords(url: string, signal: { cancelled: boolean }): Promise<DetectedWord[]> {
  try {
    const img = new Image();
    const local = /^(blob|data):/.test(url) || new URL(url, location.href).origin === location.origin;
    if (!local) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    if (signal.cancelled) return [];
    const W = img.naturalWidth,
      H = img.naturalHeight;
    if (!W || !H) return [];
    // Scale down before reading pixels: the detector would do it anyway, and this is far less memory.
    const scale = Math.min(1, MAX_SIDE / Math.max(W, H));
    const w = Math.max(1, Math.round(W * scale)),
      h = Math.max(1, Math.round(H * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h);
    await yieldToBrowser();
    if (signal.cancelled) return [];
    return detectWords(pixels, { maxSide: MAX_SIDE });
  } catch {
    return [];
  }
}
