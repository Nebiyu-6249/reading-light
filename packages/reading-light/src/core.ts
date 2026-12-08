import { detectPixelWords, type PixelImage } from './detect/detect-words';
import type { DetectedWord } from './types';

export type { Box, Word, DetectedWord } from './types';
export type { PixelImage } from './detect/detect-words';

export type DetectOptions = {
  /** The image is scaled down so its longest side is at most this many pixels before detection. Default 1100. */
  maxSide?: number;
};

/**
 * Finds word boxes in an image of a document, in reading order.
 * Pass an `ImageData` or anything with the same shape (RGBA bytes, width, height).
 * Returns an empty array when the image holds no text.
 */
export function detectWords(image: PixelImage, options?: DetectOptions): DetectedWord[] {
  const { width, height } = image;
  if (!width || !height) return [];
  const { words } = detectPixelWords(image, options);
  return words.map((q) => ({
    x: (q.cx - q.w / 2) / width,
    y: (q.cy - q.h / 2) / height,
    w: q.w / width,
    h: q.h / height,
    angle: (q.angle * 180) / Math.PI,
    line: q.line,
    block: q.block,
  }));
}
