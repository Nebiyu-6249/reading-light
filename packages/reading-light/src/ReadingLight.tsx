import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_COLOR, Reader } from './engine/reader';
import { level, place } from './engine/rhythm';
import { findWords } from './load';
import type { ReadingLightProps, Word } from './types';

// useLayoutEffect warns during server rendering. Both run only in the browser.
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const wrapStyle: CSSProperties = { position: 'relative', display: 'block' };
const imgStyle: CSSProperties = { display: 'block', width: '100%', height: 'auto' };
const canvasStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  mixBlendMode: 'multiply',
};

/** A stable key for a words array, so passing a new array with the same words does not restart. */
function wordsKey(words: Word[] | undefined): string {
  if (!words) return '';
  let s = String(words.length);
  for (const q of words) s += `|${q.x},${q.y},${q.w},${q.h},${q.angle ?? 0},${q.text ?? ''}`;
  return s;
}

export function ReadingLight({
  src,
  alt,
  status,
  look = 'marker',
  color = DEFAULT_COLOR,
  speed = 1,
  words,
  onComplete,
}: ReadingLightProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readerRef = useRef<Reader | null>(null);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  const [url, setUrl] = useState<string | null>(typeof src === 'string' ? src : null);
  useIsoLayoutEffect(() => {
    if (typeof src === 'string') {
      setUrl(src);
      return;
    }
    const u = URL.createObjectURL(src);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [src]);

  // One reader per mounted component. Unmounting cancels everything.
  useIsoLayoutEffect(() => {
    const canvas = canvasRef.current!,
      img = imgRef.current!;
    const reader = new Reader(canvas);
    readerRef.current = reader;
    reader.onFinished = () => completeRef.current?.();
    const measure = () => {
      const r = img.getBoundingClientRect();
      reader.resize(r.width, r.height, window.devicePixelRatio || 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(img);
    return () => {
      ro.disconnect();
      reader.destroy();
      readerRef.current = null;
    };
  }, []);

  useIsoLayoutEffect(() => {
    readerRef.current?.setOptions({ look, color, speed });
  }, [look, color, speed]);

  // Status first, so a new page starts in the right state.
  useIsoLayoutEffect(() => {
    readerRef.current?.setStatus(status);
  }, [status]);

  const key = wordsKey(words);
  const wordsRef = useRef(words);
  wordsRef.current = words;
  useEffect(() => {
    const reader = readerRef.current;
    if (!reader || !url) return;
    reader.reset();
    const given = wordsRef.current;
    if (given) {
      reader.setWords(level(place(given)));
      return;
    }
    const signal = { cancelled: false };
    findWords(url, signal).then((found) => {
      if (!signal.cancelled) reader.setWords(level(place(found)));
    });
    return () => {
      signal.cancelled = true;
    };
  }, [url, key]);

  return (
    <div style={wrapStyle}>
      <img ref={imgRef} src={url ?? undefined} alt={alt} style={imgStyle} />
      <canvas ref={canvasRef} aria-hidden="true" style={canvasStyle} />
    </div>
  );
}
