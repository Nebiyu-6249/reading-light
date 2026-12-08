// Exposes pdfToPage to the browser tests.
import { pdfToPage } from '../../src/pdf';

(window as any).readPdf = async (base64: string, page: number) => {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const result = await pdfToPage(new Blob([bytes], { type: 'application/pdf' }), page);
  const bitmap = await createImageBitmap(result.src);
  return { width: bitmap.width, height: bitmap.height, type: result.src.type, words: result.words };
};
