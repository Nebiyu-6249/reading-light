// The scene recorded for the top of the README: the article being read, with the form beside it.
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ReadingLight, type Field } from 'reading-light';

declare global {
  interface Window {
    answer(): void;
  }
}

// The image is the top of the article sample, CROP pixels tall and 1400 wide (set by record.mjs).
declare const CROP: number;
const rel = (x: number, y: number, w: number, h: number) => ({ x: x / 1400, y: y / CROP, w: w / 1400, h: h / CROP });

// Boxes as a document model would return them, relative to the image.
const found = [
  { id: 'section', label: 'Section', value: 'Notes on work', box: rel(122, 116, 217, 23) },
  { id: 'title', label: 'Title', value: 'The lamp at the end of the desk', box: rel(123, 160, 1149, 76) },
];

function Scene() {
  const refs = { section: useRef<HTMLInputElement>(null), title: useRef<HTMLInputElement>(null) };
  const [answered, setAnswered] = useState(false);
  const [landed, setLanded] = useState(false);
  window.answer = () => setAnswered(true);
  const fields: Field[] = answered ? found.map((f) => ({ ...f, target: refs[f.id as keyof typeof refs] })) : [];
  return (
    <div className="scene">
      <div className="page">
        <ReadingLight
          src="/page.jpg"
          alt="A printed article"
          status={answered ? 'done' : 'reading'}
          fields={fields}
          onComplete={() => setLanded(true)}
        />
      </div>
      <form className="form">
        <p className="state">{answered ? 'The model answered.' : 'Waiting for the model.'}</p>
        <p className="heading">What the model found</p>
        {found.map((f) => (
          <label key={f.id}>
            <span>{f.label}</span>
            <input ref={refs[f.id as keyof typeof refs]} value={landed ? f.value : ''} readOnly />
          </label>
        ))}
      </form>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Scene />);
