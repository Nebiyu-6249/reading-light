import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_COLOR, INK_COLOR, MARK, Reader, STAGGER } from './engine/reader';
import { level, place, type Placed } from './engine/rhythm';
import { fly, locate, onScreen, type Flight } from './fields';
import { findWords } from './load';
import type { Box, Field, ReadingLightProps, Word } from './types';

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

/** A stable key for fields, so a new array with the same fields changes nothing. */
function fieldsKey(fields: Field[] | undefined): string {
  if (!fields) return '';
  let s = '';
  for (const f of fields) s += `|${f.id}:${f.value}:${f.box ? Object.values(f.box).join(',') : ''}`;
  return s;
}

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
  color: colorProp,
  speed = 1,
  words,
  fields,
  labels = LABELS,
  onComplete,
  className,
  style,
  crossOrigin,
}: ReadingLightProps) {
  const reduced = useReducedMotion();
  const color = colorProp ?? (look === 'ink' ? INK_COLOR : DEFAULT_COLOR);
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readerRef = useRef<Reader | null>(null);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;
  const colorRef = useRef(color);
  colorRef.current = color;
  const lookRef = useRef(look);
  lookRef.current = look;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const placedRef = useRef<Placed[] | null>(null);
  const locatedRef = useRef<(Box[] | null)[]>([]);
  // The done flow after the page is lit: values in flight, or a wait for the marks.
  const flowRef = useRef<{ cancel: () => void } | null>(null);
  const stopFlow = () => {
    flowRef.current?.cancel();
    flowRef.current = null;
  };

  /** Finds each field on the page and hands the marks to the reader. */
  const placeFields = () => {
    const placed = placedRef.current,
      list = fieldsRef.current ?? [];
    locatedRef.current = placed ? list.map((f) => locate(f, placed)) : [];
    readerRef.current?.setMarks(locatedRef.current.map((b) => b ?? []));
  };

  /** The page is lit: move each value to its target, then report complete. */
  const afterLit = () => {
    stopFlow();
    const list = fieldsRef.current ?? [];
    const complete = () => completeRef.current?.();
    if (!list.length) return complete();
    const page = imgRef.current!.getBoundingClientRect();
    const flights: Flight[] = [];
    list.forEach((f, index) => {
      const target = f.target?.current;
      const boxes = locatedRef.current[index];
      if (target) flights.push({ value: f.value, from: boxes ? onScreen(boxes, page) : null, target, index });
    });
    if (!flights.length) {
      // Nothing to move: report once the marks are drawn.
      const wait = reducedRef.current ? 0 : MARK + (list.length - 1) * STAGGER;
      const t = setTimeout(complete, wait);
      flowRef.current = { cancel: () => clearTimeout(t) };
      return;
    }
    // An ink-colored backing would hide the text, so ink values travel bare.
    const flying = fly(flights, reducedRef.current, lookRef.current === 'ink' ? 'transparent' : colorRef.current);
    let frame = 0;
    flowRef.current = {
      cancel: () => {
        cancelAnimationFrame(frame);
        flying.clear();
      },
    };
    flying.done.then(
      () => {
        complete();
        // The app fills in its values now; the copies go a frame later, so nothing flickers.
        frame = requestAnimationFrame(() => (frame = requestAnimationFrame(flying.clear)));
      },
      () => {}, // cancelled
    );
  };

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
    reader.onFinished = afterLit;
    const measure = () => {
      const r = img.getBoundingClientRect();
      reader.resize(r.width, r.height, window.devicePixelRatio || 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(img);
    return () => {
      ro.disconnect();
      stopFlow();
      reader.destroy();
      readerRef.current = null;
    };
  }, []);

  useIsoLayoutEffect(() => {
    readerRef.current?.setOptions({ look, color, speed, still: reduced });
  }, [look, color, speed, reduced]);

  // Status first, so a new page starts in the right state.
  useIsoLayoutEffect(() => {
    if (status !== 'done') stopFlow();
    readerRef.current?.setStatus(status);
  }, [status]);

  const fkey = fieldsKey(fields);
  useEffect(placeFields, [fkey]);

  const key = wordsKey(words);
  const wordsRef = useRef(words);
  wordsRef.current = words;
  useEffect(() => {
    const reader = readerRef.current;
    if (!reader || !url) return;
    stopFlow();
    reader.reset();
    placedRef.current = null;
    const use = (words: Word[]) => {
      placedRef.current = level(place(words));
      placeFields();
      reader.setWords(placedRef.current);
    };
    const given = wordsRef.current;
    if (given) return use(given);
    const signal = { cancelled: false };
    findWords(url, signal, crossOrigin).then((found) => {
      if (!signal.cancelled) use(found);
    });
    return () => {
      signal.cancelled = true;
    };
  }, [url, key, crossOrigin]);

  // The live region exists from the first render and starts empty, so screen readers
  // announce each change: "Reading document" once when reading starts, "Finished reading"
  // once when done. Repeated passes and new pages while reading change nothing here.
  const [said, setSaid] = useState('');
  useEffect(() => {
    setSaid(status === 'reading' ? labels.reading : status === 'done' ? labels.done : '');
  }, [status, labels.reading, labels.done]);

  return (
    <div className={className} style={style ? { ...style, position: style.position ?? 'relative', display: style.display ?? 'block' } : wrapStyle}>
      <span role="status" style={hiddenStyle}>
        {said}
      </span>
      <img ref={imgRef} src={url ?? undefined} alt={alt} crossOrigin={crossOrigin} style={imgStyle} />
      <canvas ref={canvasRef} aria-hidden="true" style={canvasStyle} />
    </div>
  );
}
