import { getDocument, GlobalWorkerOptions, Util, VerbosityLevel } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import type { Word } from './types';

export type { Word, Box } from './types';

export type PdfPage = {
  /** The page as a PNG, ready for the `src` prop. */
  src: Blob;
  /** Every word on the page with its text, in the order the PDF stores them. Pass as the `words` prop. */
  words: Word[];
};

export type PdfOptions = {
  /** Longest side of the rendered image in pixels. Default 1600: sharp on a 2x screen at 800 px wide. */
  maxSide?: number;
};

/** Whether a string starts with something other than a space, so it can continue a word. */
const m0 = (s: string) => /^\S/.test(s);

/**
 * Renders one page of a PDF to an image and lists its words with their text.
 * Pages count from 1. Runs in the browser; the file never leaves it.
 *
 * pdfjs-dist does the work. Set `GlobalWorkerOptions.workerSrc` to parse in a worker;
 * without it, the page is parsed on the main thread.
 */
export async function pdfToPage(
  file: Blob | ArrayBuffer | Uint8Array | string,
  page = 1,
  { maxSide = 1600 }: PdfOptions = {},
): Promise<PdfPage> {
  if (!GlobalWorkerOptions.workerSrc && !GlobalWorkerOptions.workerPort) {
    // Bundlers resolve this import, so no worker URL has to be configured.
    await import('pdfjs-dist/build/pdf.worker.min.mjs');
  }
  const source =
    typeof file === 'string'
      ? { url: file }
      : { data: file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array(file) };
  const task = getDocument({ ...source, verbosity: VerbosityLevel.ERRORS });
  try {
    const doc = await task.promise;
    const p = await doc.getPage(page);
    const base = p.getViewport({ scale: 1 });
    const viewport = p.getViewport({ scale: maxSide / Math.max(base.width, base.height) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await p.render({ canvas, viewport }).promise; // on white, as PDFs expect
    const text = await p.getTextContent();
    const words: Word[] = [];
    const measure = document.createElement('canvas').getContext('2d')!;
    // Where the last item ended, if it ended mid-word: ligatures like "fi" are often their own item.
    let open: { x: number; y: number; size: number } | null = null;
    for (const item of text.items as TextItem[]) {
      if (!item.str || !item.str.trim()) {
        open = null;
        continue;
      }
      const style = text.styles[item.fontName];
      const [a, b, c, d, e, f] = Util.transform(viewport.transform, item.transform) as number[];
      const size = Math.hypot(c!, d!),
        angle = Math.atan2(b!, a!),
        cos = Math.cos(angle),
        sin = Math.sin(angle);
      // The item's width is known; share it between its words by how wide each is in a similar font.
      measure.font = `${size}px ${style?.fontFamily ?? 'sans-serif'}`;
      const full = measure.measureText(item.str).width || 1,
        k = (item.width * viewport.scale) / full;
      const ascent = (style?.ascent ?? 0.8) * size,
        descent = Math.abs(style?.descent ?? -0.2) * size;
      const startX = e!,
        startY = f!;
      const joins = open && m0(item.str) && Math.hypot(startX - open.x, startY - open.y) < open.size * 0.3;
      for (const m of item.str.matchAll(/\S+/g)) {
        const x0 = measure.measureText(item.str.slice(0, m.index)).width * k,
          w = measure.measureText(m[0]).width * k,
          h = ascent + descent;
        // Center of the word, in its own frame from the baseline origin, then rotated onto the page.
        const lx = x0 + w / 2,
          ly = (descent - ascent) / 2;
        const cx = e! + lx * cos - ly * sin,
          cy = f! + lx * sin + ly * cos;
        const word: Word = {
          x: (cx - w / 2) / canvas.width,
          y: (cy - h / 2) / canvas.height,
          w: w / canvas.width,
          h: h / canvas.height,
          angle: (angle * 180) / Math.PI,
          text: m[0],
        };
        const prev = words[words.length - 1];
        if (joins && m.index === 0 && prev) {
          // Continue the previous word: "fi" + "xes" is "fixes".
          const x1 = Math.max(prev.x + prev.w, word.x + word.w),
            y1 = Math.max(prev.y + prev.h, word.y + word.h);
          prev.x = Math.min(prev.x, word.x);
          prev.y = Math.min(prev.y, word.y);
          prev.w = x1 - prev.x;
          prev.h = y1 - prev.y;
          prev.text = (prev.text ?? '') + m[0];
        } else words.push(word);
      }
      const end = item.width * viewport.scale;
      open = /\s$/.test(item.str) || item.hasEOL ? null : { x: e! + end * cos, y: f! + end * sin, size };
    }
    const src = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the page.'))), 'image/png'),
    );
    return { src, words };
  } finally {
    await task.destroy();
  }
}
