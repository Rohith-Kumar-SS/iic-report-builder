import { Download, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { closePdf, openPdf, renderPage } from '../export/pdfPages';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/overlay';

/** Shows the exact PDF that will be downloaded, page by page. */
export function PdfPreview({
  open, onClose, make, onDownload,
}: {
  open: boolean;
  onClose: () => void;
  make: () => Promise<Uint8Array>;
  onDownload: (bytes: Uint8Array) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const [pages, setPages] = useState(0);

  useEffect(() => {
    if (!open) { setBytes(null); setPages(0); return; }
    let alive = true;
    setState('busy');
    (async () => {
      const b = await make();
      if (!alive) return;
      setBytes(b);
      const doc = await openPdf(b);
      setPages(doc.numPages);
      const el = host.current;
      if (!el) return;
      el.innerHTML = '';
      const width = Math.min(820, el.clientWidth - 8) * Math.min(2, window.devicePixelRatio || 1);
      for (let i = 1; i <= doc.numPages && alive; i++) {
        const c = await renderPage(doc, i, width);
        c.style.width = '100%';
        c.className = 'block rounded-sm bg-white shadow-[0_8px_30px_-12px_rgb(23_26_61/0.4)]';
        c.setAttribute('aria-label', `Page ${i}`);
        const wrap = document.createElement('div');
        wrap.className = 'flex flex-col items-center gap-1.5';
        const n = document.createElement('span');
        n.className = 'font-mono text-[11px] text-ink-3';
        n.textContent = `Page ${i} of ${doc.numPages}`;
        wrap.append(c, n);
        el.appendChild(wrap);
      }
      closePdf(doc);
      if (alive) setState('idle');
    })().catch(() => alive && setState('error'));
    return () => { alive = false; };
  }, [open, make]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title={pages ? `PDF preview · ${pages} page${pages === 1 ? '' : 's'}` : 'PDF preview'}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" disabled={!bytes} icon={<Download className="size-4" />} onClick={() => bytes && onDownload(bytes)}>Download this PDF</Button>
        </>
      }
    >
      {state === 'busy' && !pages && (
        <div className="flex flex-col items-center gap-3 py-16 text-ink-2"><Loader2 className="size-6 animate-spin text-indigo" /> Laying out the pages…</div>
      )}
      {state === 'error' && <p className="py-10 text-center text-sm text-crimson">The PDF could not be built. Check that the photos open on this computer, then try again.</p>}
      <div ref={host} className="desk-grid -mx-5 -my-4 flex flex-col gap-6 px-6 py-6" />
    </Dialog>
  );
}
