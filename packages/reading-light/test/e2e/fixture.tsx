// A small app around the component, driven by the browser tests through window.fixture.
import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ReadingLight, type Field, type Look, type Status, type Word } from '../../src/index';

const q = new URLSearchParams(location.search);

/** A blank sheet of paper as a Blob, so tests can check the sweep and Blob sources. */
async function blankPage(): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 1000;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fbfaf6';
  ctx.fillRect(0, 0, 800, 1000);
  return new Promise((resolve) => c.toBlob((b) => resolve(b!), 'image/png'));
}

declare global {
  interface Window {
    fixture: {
      completed: number;
      setStatus(s: Status): void;
      setSrc(s: string): void;
      setWidth(w: number): void;
      setShown(v: boolean): void;
    };
  }
}

const blank = await blankPage();
const pick = (s: string) => (s === 'blank' ? blank : s);

function App() {
  const [status, setStatus] = useState<Status>((q.get('status') as Status) ?? 'reading');
  const [src, setSrc] = useState<string | Blob>(pick(q.get('src') ?? '/page.jpg'));
  const [width, setWidth] = useState(Number(q.get('width') ?? 600));
  const [shown, setShown] = useState(true);
  const title = useRef<HTMLInputElement>(null);
  const total = useRef<HTMLInputElement>(null);
  const mode = q.get('fields');
  // A few words with text, laid out like one line of a receipt.
  const words: Word[] | undefined =
    mode === 'text'
      ? ['Total', 'due', '$513.11', 'today'].map((text, i) => ({ x: 0.1 + i * 0.2, y: 0.3, w: 0.15, h: 0.04, text }))
      : undefined;
  const fields: Field[] | undefined =
    mode === 'box'
      ? [
          { id: 'title', value: 'The lamp at the end of the desk', box: { x: 0.085, y: 0.085, w: 0.83, h: 0.05 }, target: title },
          { id: 'total', value: '14', target: total },
        ]
      : mode === 'text'
        ? [{ id: 'total', value: '513.11', target: total }]
        : undefined;
  Object.assign(window.fixture, { setStatus, setSrc: (s: string) => setSrc(pick(s)), setWidth, setShown });
  return (
    <div id="box" style={{ width }}>
      {shown && (
        <ReadingLight
          src={src}
          alt="Test page"
          status={status}
          speed={Number(q.get('speed') ?? 1)}
          look={(q.get('look') as Look) ?? undefined}
          words={words}
          fields={fields}
          onComplete={() => window.fixture.completed++}
          crossOrigin={(q.get('cross') as 'anonymous' | null) ?? undefined}
          className="reading"
          style={{ outline: '1px solid rgb(1, 2, 3)', position: q.get('position') === 'absolute' ? 'absolute' : undefined }}
        />
      )}
      <form style={{ marginTop: 24, display: 'grid', gap: 12 }}>
        <input ref={title} aria-label="Title" style={{ font: '16px sans-serif', padding: '6px 8px', width: 400 }} />
        <input ref={total} aria-label="Total" style={{ font: '16px sans-serif', padding: '6px 8px', width: 160 }} />
      </form>
    </div>
  );
}

window.fixture = { completed: 0 } as Window['fixture'];
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
