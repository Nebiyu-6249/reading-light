import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_COLOR, Reader } from './engine/reader';
import { level, place } from './engine/rhythm';
import { findWords } from './load';
import type { ReadingLightProps, Word } from './types';

// useLayoutEffect warns during server rendering. Both run only in the browser.
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const wrapStyle: CSSProperties = { position: 'relative', display: 'block' };
const imgStyle: CSSProperties = { display: 'block', width: '100%', height: 'auto' };
// Read by screen readers, invisible on screen.
const hiddenStyle: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

const LABELS = { reading: 'Reading document', done: 'Finished reading' };
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** Follows the reduced motion setting, including changes while the page is open. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useIsoLayoutEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(REDUCED_MOTION);
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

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
  labels = LABELS,
  onComplete,
}: ReadingLightProps) {
  const reduced = useReducedMotion();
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
    readerRef.current?.setOptions({ look, color, speed, still: reduced });
  }, [look, color, speed, reduced]);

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

  // The live region exists from the first render and starts empty, so screen readers
  // announce each change: "Reading document" once when reading starts, "Finished reading"
  // once when done. Repeated passes and new pages while reading change nothing here.
  const [said, setSaid] = useState('');
  useEffect(() => {
    setSaid(status === 'reading' ? labels.reading : status === 'done' ? labels.done : '');
  }, [status, labels.reading, labels.done]);

  return (
    <div style={wrapStyle}>
      <span role="status" style={hiddenStyle}>
        {said}
      </span>
      <img ref={imgRef} src={url ?? undefined} alt={alt} style={imgStyle} />
      <canvas ref={canvasRef} aria-hidden="true" style={canvasStyle} />
    </div>
  );
}
