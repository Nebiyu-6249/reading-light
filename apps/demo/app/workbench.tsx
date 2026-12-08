'use client';

import { createRef, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ReadingLight, type Field, type Look, type Status, type Word } from 'reading-light';
import samples from './samples.json';

type Sample = (typeof samples)[number];
type Page = { key: string; src: string | Blob; alt: string; words?: Word[]; sample?: Sample; name: string };

// Stands in for the app's model: it answers after a few seconds.
const MODEL_TIME = 6500;

const LOOKS: { id: Look; name: string; note: string }[] = [
  { id: 'marker', name: 'Marker', note: 'A highlighter follows the text and stays.' },
  { id: 'spotlight', name: 'Spotlight', note: 'The page dims; a pool of light reads along.' },
  { id: 'ink', name: 'Ink', note: 'A pen underlines each line as it goes.' },
];

const COLORS = [
  { value: '#ffd60a', name: 'Yellow' },
  { value: '#8be0a4', name: 'Mint' },
  { value: '#ff9f8a', name: 'Coral' },
  { value: '#8ecdf0', name: 'Sky' },
];

const fromSample = (s: Sample): Page => ({ key: s.id, src: s.src, alt: s.alt, sample: s, name: s.name });

function snippet(look: Look, color: string | null, speed: number): string {
  const props = ['  src={file}', '  alt="Uploaded document"', '  status={status}'];
  if (look !== 'marker') props.push(`  look="${look}"`);
  if (color) props.push(`  color="${color}"`);
  if (speed !== 1) props.push(`  speed={${speed}}`);
  props.push('  fields={fields}', '  onComplete={fillForm}');
  return `import { ReadingLight } from 'reading-light';\n\n<ReadingLight\n${props.join('\n')}\n/>`;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-ink pt-6">
      <h2 className="flex items-baseline gap-4 font-serif text-2xl">
        <span className="font-mono text-sm text-muted">{String(n).padStart(2, '0')}</span>
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Workbench() {
  const [page, setPage] = useState<Page>(() => fromSample(samples.find((s) => s.id === 'article')!));
  const [status, setStatus] = useState<Status>('reading');
  const [run, setRun] = useState(0);
  const [look, setLook] = useState<Look>('marker');
  const [color, setColor] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);

  // The model answers a while after each new read.
  useEffect(() => {
    if (status !== 'reading') return;
    const t = setTimeout(() => setStatus('done'), MODEL_TIME);
    return () => clearTimeout(t);
  }, [status, run]);

  const read = useCallback((next?: Page) => {
    if (next) setPage(next);
    setValues({});
    setStatus('reading');
    setRun((n) => n + 1);
  }, []);

  // One ref per field of the page, pointing at its input in the form.
  const targets = useMemo(() => {
    const refs: Record<string, RefObject<HTMLInputElement | null>> = {};
    for (const f of page.sample?.fields ?? []) refs[f.id] = createRef<HTMLInputElement>();
    return refs;
  }, [page]);
  const fields: Field[] | undefined = useMemo(
    () => page.sample?.fields.map((f) => ({ id: f.id, value: f.value, box: f.box, target: targets[f.id] })),
    [page, targets],
  );

  const onComplete = useCallback(() => {
    setValues(Object.fromEntries((page.sample?.fields ?? []).map((f) => [f.id, f.value])));
  }, [page]);

  const open = async (file: File | undefined) => {
    if (!file) return;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setBusy('Turning the first page into an image…');
      try {
        const { pdfToPage } = await import('reading-light/pdf');
        const { src, words } = await pdfToPage(file, 1);
        read({ key: `${file.name}-${Date.now()}`, src, words, alt: `First page of ${file.name}`, name: file.name });
        setBusy(null);
      } catch {
        setBusy('That PDF could not be opened.');
      }
      return;
    }
    if (!file.type.startsWith('image/')) {
      setBusy('Drop an image or a PDF.');
      return;
    }
    setBusy(null);
    read({ key: `${file.name}-${Date.now()}`, src: file, alt: `Your file, ${file.name}`, name: file.name });
  };

  const code = snippet(look, color, speed);
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const state =
    status === 'reading' ? 'Waiting for the model. Reading the page.' : status === 'done' ? 'The model answered.' : status === 'error' ? 'The model failed. The page stays readable.' : '';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-20">
      <div className="lg:sticky lg:top-10 lg:self-start">
        <figure className="m-0">
          <div className="mx-auto max-w-[34rem] border border-rule bg-white">
            <ReadingLight
              src={page.src}
              alt={page.alt}
              status={status}
              look={look}
              color={color ?? undefined}
              speed={speed}
              words={page.words}
              fields={fields}
              onComplete={onComplete}
            />
          </div>
          <figcaption className="mx-auto mt-4 flex max-w-[34rem] flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-sm text-muted">
            <span aria-hidden="true">{state}</span>
            <span className="flex gap-5">
              {status === 'reading' ? (
                <>
                  <button type="button" onClick={() => setStatus('done')} className="cursor-pointer text-ink underline underline-offset-4">
                    Answer now
                  </button>
                  <button type="button" onClick={() => setStatus('error')} className="cursor-pointer text-ink underline underline-offset-4">
                    Fail
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => read()} className="cursor-pointer text-ink underline underline-offset-4">
                  Read again
                </button>
              )}
            </span>
          </figcaption>
        </figure>

        {page.sample ? (
          <form className="mx-auto mt-8 grid max-w-[34rem] grid-cols-[minmax(0,1fr)] gap-3" onSubmit={(e) => e.preventDefault()} aria-label="What the model found">
            <p className="text-sm text-muted">What the model found</p>
            {page.sample.fields.map((f) => (
              <label key={f.id} className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4">
                <span className="text-sm">{f.label}</span>
                <input
                  ref={targets[f.id]}
                  readOnly
                  value={values[f.id] ?? ''}
                  className="w-full border border-rule bg-white px-3 py-2 font-sans text-base text-ink outline-none focus:border-ink"
                />
              </label>
            ))}
          </form>
        ) : (
          <p className="mx-auto mt-8 max-w-[34rem] text-sm text-muted">
            Your own files get no form: there is no model on this page, so nothing is extracted.
          </p>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-16">
        <Step n={1} title="Choose a page">
          <fieldset>
            <legend className="sr-only">Sample pages</legend>
            <ul className="divide-y divide-rule border-y border-rule">
              {samples.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-baseline gap-4 py-3">
                    <input
                      type="radio"
                      name="sample"
                      checked={page.key === s.id}
                      onChange={() => read(fromSample(s))}
                      className="translate-y-0.5 accent-ink"
                    />
                    <span>
                      <span className="block">{s.name}</span>
                      <span className="block text-sm text-muted">{s.note}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              open(e.dataTransfer.files[0]);
            }}
            className={`mt-6 block cursor-pointer border border-dashed px-5 py-8 text-center focus-within:border-ink ${
              dragging ? 'border-ink bg-white' : 'border-muted'
            }`}
          >
            <input
              type="file"
              accept="image/*,application/pdf"
              className="sr-only"
              onChange={(e) => {
                open(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <span className="block">Drop an image or a PDF here, or choose one</span>
            <span className="mt-1 block text-sm text-muted">It stays in this browser. Nothing is uploaded.</span>
          </label>
          <p className="mt-3 min-h-5 text-sm text-muted" aria-live="polite">
            {busy ?? (page.sample ? '' : `Showing ${page.name}.`)}
          </p>
        </Step>

        <Step n={2} title="Choose a look">
          <fieldset>
            <legend className="sr-only">Look</legend>
            <div className="grid gap-3">
              {LOOKS.map((l) => (
                <label key={l.id} className="flex cursor-pointer items-baseline gap-4">
                  <input type="radio" name="look" checked={look === l.id} onChange={() => setLook(l.id)} className="translate-y-0.5 accent-ink" />
                  <span>
                    {l.name} <span className="text-sm text-muted">{l.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-8">
            <legend className="text-sm text-muted">Color</legend>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="color" checked={color === null} onChange={() => setColor(null)} className="accent-ink" />
                Default
              </label>
              {COLORS.map((c) => (
                <label key={c.value} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="radio" name="color" checked={color === c.value} onChange={() => setColor(c.value)} className="accent-ink" />
                  <span aria-hidden="true" className="inline-block h-4 w-6 border border-rule" style={{ background: c.value }} />
                  {c.name}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="mt-8 block">
            <span className="flex justify-between text-sm text-muted">
              <span>Speed</span>
              <output>{speed}x, about {Math.round(22 * speed)} words a second</output>
            </span>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.25}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="mt-3 w-full accent-ink"
            />
          </label>
        </Step>

        <Step n={3} title="Use it">
          <div className="flex items-baseline justify-between border border-b-0 border-rule bg-white px-5 py-2 text-sm text-muted">
            <span>Follows your choices above</span>
            <button type="button" onClick={copy} className="cursor-pointer text-ink underline underline-offset-4">
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="overflow-x-auto border border-rule bg-white px-5 py-4 font-mono text-[13px] leading-relaxed">
            <code>{code}</code>
          </pre>
          <p className="mt-6 text-sm leading-relaxed text-muted">
            Set <code className="font-mono text-ink">status</code> to <code className="font-mono text-ink">&apos;done&apos;</code> when your
            model answers. Each field&apos;s value moves from the page into its <code className="font-mono text-ink">target</code>, then{' '}
            <code className="font-mono text-ink">onComplete</code> runs.
          </p>
          <pre className="mt-6 overflow-x-auto border border-rule bg-white px-5 py-4 font-mono text-[13px]">
            <code>npm install reading-light</code>
          </pre>
        </Step>
      </div>
    </div>
  );
}
