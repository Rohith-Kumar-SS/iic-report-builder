// Renders pages of an uploaded PDF to images (Word annexure, thumbnails, PDF preview).
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let lib: Promise<typeof import('pdfjs-dist')> | null = null;

async function pdfjs() {
  if (!lib)
    lib = import('pdfjs-dist').then((m) => {
      m.GlobalWorkerOptions.workerSrc = workerUrl;
      return m;
    });
  return lib;
}

const tasks = new WeakMap<PDFDocumentProxy, { destroy: () => Promise<void> }>();

export async function openPdf(data: ArrayBuffer | Uint8Array): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  const task = m.getDocument({ data: data instanceof Uint8Array ? data.slice() : new Uint8Array(data) });
  const doc = await task.promise;
  tasks.set(doc, task);
  return doc;
}

/** Frees the worker memory held by a document from openPdf. */
export async function closePdf(doc: PDFDocumentProxy) {
  await tasks.get(doc)?.destroy();
  tasks.delete(doc);
}

export async function renderPage(doc: PDFDocumentProxy, n: number, width: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
  return canvas;
}

/** Every page as a JPEG data URL with its size in pixels. */
export async function pdfToImages(data: ArrayBuffer, width = 1400) {
  const doc = await openPdf(data);
  const out: { dataUrl: string; width: number; height: number }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await renderPage(doc, i, width);
    out.push({ dataUrl: c.toDataURL('image/jpeg', 0.85), width: c.width, height: c.height });
  }
  await closePdf(doc);
  return out;
}
