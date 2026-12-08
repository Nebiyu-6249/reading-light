'use client';

import { useEffect, useState } from 'react';
import { ReadingLight } from 'reading-light';

type Status = 'idle' | 'reading' | 'done' | 'error';

// Stands in for the app's model: it answers after a few seconds.
const MODEL_TIME = 7000;

export function Hero() {
  const [status, setStatus] = useState<Status>('reading');
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (status !== 'reading') return;
    const t = setTimeout(() => setStatus('done'), MODEL_TIME);
    return () => clearTimeout(t);
  }, [status, run]);

  const again = () => {
    setStatus('idle');
    setRun((n) => n + 1);
    requestAnimationFrame(() => setStatus('reading'));
  };

  return (
    <figure className="m-0">
      <div className="border border-rule bg-white shadow-[0_1px_0_var(--color-rule)]">
        <ReadingLight
          src="/samples/article.jpg"
          alt="A printed two-column article titled The lamp at the end of the desk."
          status={status}
        />
      </div>
      <figcaption className="mt-4 flex items-baseline justify-between gap-6 text-sm text-muted">
        <span aria-hidden="true">{status === 'done' ? 'The model answered. Finished reading.' : 'Waiting for the model. Reading the page.'}</span>
        {status === 'done' ? (
          <button type="button" onClick={again} className="cursor-pointer text-ink underline underline-offset-4">
            Read again
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStatus('done')}
            className="cursor-pointer text-ink underline underline-offset-4"
          >
            Answer now
          </button>
        )}
      </figcaption>
    </figure>
  );
}
