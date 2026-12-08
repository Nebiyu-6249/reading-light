// The README example, as written there, in a page of its own.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { fromGemini, fromTextract } from '../readme/boxes';
import { Receipt } from '../readme/Receipt';
import type { Box } from '../../src/index';

declare global {
  interface Window {
    answer(via: 'gemini' | 'textract'): void;
  }
}

// Where the article's title is printed, as each service would report it.
const title = 'The lamp at the end of the desk';
const gemini: [number, number, number, number] = [85, 85, 135, 915];
const textract = { Left: 0.085, Top: 0.085, Width: 0.83, Height: 0.05 };

function App() {
  const [file, setFile] = useState<File>();
  const [total, setTotal] = useState<{ value: string; box: Box }>();
  useEffect(() => {
    fetch('/page.jpg')
      .then((r) => r.blob())
      .then((b) => setFile(new File([b], 'page.jpg', { type: 'image/jpeg' })));
  }, []);
  window.answer = (via) => setTotal({ value: title, box: via === 'gemini' ? fromGemini(gemini) : fromTextract(textract) });
  return <div style={{ width: 600 }}>{file && <Receipt file={file} total={total} />}</div>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
