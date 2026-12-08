import type { DetectedWord } from './types';

const MAX_SIDE = 1100;

/** Hands control back to the browser so the page stays responsive. */
const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Loads an image and finds its words. Resolves to an empty list when the image
 * cannot be read (it failed to load, or it comes from another origin), so the
 * caller can fall back to the sweep without an error. To detect words on an image
 * from another origin, pass `crossOrigin` (if its server allows CORS), or fetch it and pass the Blob.
 */
export async function findWords(
  url: string,
  signal: { cancelled: boolean },
  crossOrigin?: 'anonymous' | 'use-credentials',
): Promise<DetectedWord[]> {
  try {
    // crossOrigin only when the app asks for it. A CORS request to a server that does not allow it
    // makes the browser log an error we cannot catch. Without it, an image from another origin taints
    // the canvas, getImageData throws a SecurityError, and the caller quietly falls back to the sweep.
    // Loaded on demand: apps that pass words never download the detector,
    // and for the rest it downloads while the image does.
    const core = import('./core');
    const img = new Image();
    img.decoding = 'async';
    if (crossOrigin) img.crossOrigin = crossOrigin;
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
    const { detectWords } = await core;
    if (signal.cancelled) return [];
    return detectWords(pixels, { maxSide: MAX_SIDE });
  } catch {
    return [];
  }
}
