// A small app around the component, driven by the browser tests through window.fixture.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ReadingLight, type Status } from '../../src/index';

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
  Object.assign(window.fixture, { setStatus, setSrc: (s: string) => setSrc(pick(s)), setWidth, setShown });
  return (
    <div id="box" style={{ width }}>
      {shown && (
        <ReadingLight
          src={src}
          alt="Test page"
          status={status}
          speed={Number(q.get('speed') ?? 1)}
          onComplete={() => window.fixture.completed++}
        />
      )}
    </div>
  );
}

window.fixture = { completed: 0 } as Window['fixture'];
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
