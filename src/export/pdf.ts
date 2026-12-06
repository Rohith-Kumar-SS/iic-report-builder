// PDF export with pdfmake (selectable text, embedded Carlito = Calibri metrics).
// Uploaded attendance PDFs are appended afterwards with pdf-lib.
import type { Content, ContentText, TableCell } from 'pdfmake/interfaces';
import amritaLogo from '../assets/amrita-logo.png';
import iicLogo from '../assets/iic-logo.png';
import regular from '../assets/fonts/Carlito-Regular.ttf?url';
import bold from '../assets/fonts/Carlito-Bold.ttf?url';
import italic from '../assets/fonts/Carlito-Italic.ttf?url';
import boldItalic from '../assets/fonts/Carlito-BoldItalic.ttf?url';
import { buildDoc, type Block, type Para } from '../model/doc';
import type { Report, Settings } from '../model/types';
import { blobToDataUrl, imageForExport } from '../store/files';
import { getFile } from '../store/db';

const PT = 72;
const PAGE = { LETTER: { w: 8.5 * PT, h: 11 * PT }, A4: { w: 595.28, h: 841.89 } };
const MARGIN = { left: 0.625 * PT, right: 0.625 * PT, top: 0.5 * PT, bottom: 0.55 * PT };
const LINE = '#000000';
const SHADE_LABEL = '#E7E6E6';
const SHADE_HEAD = '#BFBFBF';
const LINK = '#0563C1';
export const PHOTO_ASPECT = 4 / 3;

type PdfMake = typeof import('pdfmake/build/pdfmake');
let pdfMakePromise: Promise<PdfMake> | null = null;

async function toBase64(url: string): Promise<string> {
  const buf = await (await fetch(url)).arrayBuffer();
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function loadPdfMake(): Promise<PdfMake> {
  if (!pdfMakePromise)
    pdfMakePromise = (async () => {
      const mod = await import('pdfmake/build/pdfmake');
      const pdfMake = ((mod as unknown as { default?: PdfMake }).default ?? mod) as PdfMake;
      const [r, b, i, bi] = await Promise.all([regular, bold, italic, boldItalic].map(toBase64));
      pdfMake.addVirtualFileSystem({
        'Carlito-Regular.ttf': r,
        'Carlito-Bold.ttf': b,
        'Carlito-Italic.ttf': i,
        'Carlito-BoldItalic.ttf': bi,
      });
      pdfMake.addFonts({
        Carlito: { normal: 'Carlito-Regular.ttf', bold: 'Carlito-Bold.ttf', italics: 'Carlito-Italic.ttf', bolditalics: 'Carlito-BoldItalic.ttf' },
      });
      return pdfMake;
    })();
  return pdfMakePromise;
}

async function urlToDataUrl(url: string) {
  return blobToDataUrl(await (await fetch(url)).blob());
}

// pdfmake treats the break after a hyphen, dash or slash as a word gap when it justifies a line,
// so "real-world" printed as "real- world". Words like that go in as unbreakable pieces.
const JOINED = /^\S*[^\s\-–/][-–/]+[^\s\-–/]\S*$/;

function splitJoined(text: string): { text: string; noWrap?: boolean }[] {
  const out: { text: string; noWrap?: boolean }[] = [];
  for (const piece of text.split(/(\s+)/)) {
    if (!piece) continue;
    const joined = JOINED.test(piece) && piece.length <= 40;
    const last = out[out.length - 1];
    if (!joined && last && !last.noWrap) last.text += piece;
    else out.push(joined ? { text: piece, noWrap: true } : { text: piece });
  }
  return out;
}

function runs(p: Para, extra: Partial<ContentText> = {}): ContentText[] {
  return p.flatMap((r) => {
    const style = {
      bold: r.bold || undefined,
      italics: r.italic || undefined,
      sup: r.sup || undefined,
      ...(r.link ? { link: r.link, color: LINK, decoration: 'underline' as const } : {}),
      ...extra,
    };
    if (r.link || r.sup) return [{ text: r.text, ...style }];
    return splitJoined(r.text).map((piece) => ({ ...piece, ...style }));
  });
}

function widthsFor(weights: number[], total: number) {
  const cols = weights.length;
  const avail = total - cols * 10 - (cols + 1) * 0.75;
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => (w / sum) * avail);
}

const gridLayout = {
  hLineWidth: () => 0.75,
  vLineWidth: () => 0.75,
  hLineColor: () => LINE,
  vLineColor: () => LINE,
  paddingLeft: () => 5,
  paddingRight: () => 5,
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

export interface ExportImages {
  /** imageId -> data url (+ size) */
  photos: Map<string, { dataUrl: string; width: number; height: number }>;
  figures: Map<string, { dataUrl: string; width: number; height: number }>;
}

export async function collectImages(blocks: Block[], crop: boolean): Promise<ExportImages> {
  const photos = new Map();
  const figures = new Map();
  for (const b of blocks) {
    if (b.t === 'photos')
      for (const it of b.items) {
        const img = await imageForExport(it.imageId, crop ? PHOTO_ASPECT : null);
        if (img) photos.set(it.imageId, img);
      }
    if (b.t === 'figure') {
      const img = await imageForExport(b.imageId, null);
      if (img) figures.set(b.imageId, img);
    }
    if (b.t === 'attachments')
      for (const a of b.items)
        if (a.type === 'image') {
          const img = await imageForExport(a.fileId, null);
          if (img) figures.set(a.fileId, img);
        }
  }
  return { photos, figures };
}

export async function buildPdfContent(r: Report, settings: Settings) {
  const blocks = buildDoc(r, { mode: 'export', justify: settings.justify });
  const page = PAGE[settings.pageSize];
  const W = page.w - MARGIN.left - MARGIN.right;
  const images = await collectImages(blocks, r.photos.crop);
  const [amrita, iic] = await Promise.all([urlToDataUrl(amritaLogo), urlToDataUrl(iicLogo)]);
  const content: Content[] = [];

  for (const b of blocks) {
    switch (b.t) {
      case 'logos': {
        // same proportions as the template's header group (4.30" + 1.78" wide)
        const scale = Math.min(1, (W - 40) / (4.3 * PT + 0.57 * PT + 1.78 * PT));
        content.push({
          columns: [
            { width: 0.28 * PT * scale, text: '' },
            { image: amrita, width: 4.3 * PT * scale },
            { width: '*', text: '' },
            { image: iic, width: 1.78 * PT * scale, margin: [0, 1, 0, 0] },
            { width: 0.3 * PT * scale, text: '' },
          ],
          margin: [0, 0, 0, 10],
        });
        break;
      }
      case 'title':
        content.push({ text: b.text, style: 'title' });
        break;
      case 'heading':
        content.push({ text: b.text, style: 'heading', headlineLevel: 1, ...(b.newPage ? { pageBreak: 'before' as const } : {}) });
        break;
      case 'subheading':
        content.push({ text: b.text, style: b.size === 'lg' ? 'subheadingLg' : 'subheading', headlineLevel: 1 });
        break;
      case 'kv':
        content.push({
          table: {
            widths: widthsFor([2405, 8035], W),
            dontBreakRows: true,
            body: b.rows.map((row) => [
              { text: row.label, bold: true, fillColor: SHADE_LABEL, fontSize: 10 },
              { text: runs(row.value), fontSize: 10 },
            ]),
          },
          layout: gridLayout,
          margin: [0, 2, 0, 8],
        });
        break;
      case 'table': {
        const head: TableCell[] = b.head.map((h) => ({
          text: h,
          bold: true,
          fontSize: 10,
          alignment: b.headAlign ?? 'center',
          fillColor: b.headShade === 'head' ? SHADE_HEAD : SHADE_LABEL,
          margin: b.big ? [0, 3, 0, 3] : [0, 0, 0, 0],
        }));
        const body: TableCell[][] = b.rows.map((row) =>
          row.map((cell, ci) => ({
            text: runs(cell),
            fontSize: b.big ? 14 : 10,
            alignment: b.align?.[ci] ?? 'left',
            fillColor: b.firstColShade && ci === 0 ? SHADE_LABEL : undefined,
            margin: b.big ? [0, 8, 0, 8] : [0, 0, 0, 0],
          })),
        );
        content.push({
          table: { widths: widthsFor(b.widths, W), headerRows: 1, dontBreakRows: true, keepWithHeaderRows: 1, body: [head, ...body] },
          layout: gridLayout,
          margin: [0, 2, 0, 8],
        });
        break;
      }
      case 'para':
        content.push({ text: runs(b.runs), alignment: b.align ?? 'justify', margin: [0, 0, 0, 6] });
        break;
      case 'list': {
        const items: Content[] = [];
        let i = 0;
        while (i < b.items.length) {
          const it = b.items[i];
          if (it.level === 1) {
            const subs: Content[] = [];
            while (i < b.items.length && b.items[i].level === 1) {
              subs.push({ text: runs(b.items[i].runs), margin: [0, 1, 0, 3] });
              i++;
            }
            items.push({ ol: subs, margin: [14, 2, 0, 2] });
            continue;
          }
          items.push({ text: runs(it.runs), alignment: settings.justify ? 'justify' : 'left', margin: [0, 0, 0, 4] });
          i++;
        }
        content.push({ ul: items, margin: [14, 2, 0, 8] });
        break;
      }
      case 'feedback':
        for (const f of b.items) {
          content.push({ text: runs(f.head), bold: true, margin: [0, 4, 0, 1] });
          content.push({ text: runs(f.text), alignment: settings.justify ? 'justify' : 'left', margin: [0, 0, 0, 5] });
        }
        break;
      case 'photos': {
        const gap = 14;
        const cw = (W - gap) / 2;
        const ch = cw / PHOTO_ASPECT;
        const cells = b.items.map((it) => {
          const img = images.photos.get(it.imageId);
          const pic: Content = img
            ? b.crop
              ? { image: img.dataUrl, width: cw, height: ch }
              : { image: img.dataUrl, fit: [cw, ch], alignment: 'center' }
            : { text: '' };
          return {
            stack: [pic, ...(b.captions && it.caption ? [{ text: it.caption, style: 'caption' }] : [])],
            unbreakable: true,
          } as Content;
        });
        for (let i = 0; i < cells.length; i += 2)
          content.push({ columns: [{ width: cw, ...(cells[i] as object) }, { width: cw, ...((cells[i + 1] ?? { text: '' }) as object) }], columnGap: gap, margin: [0, 4, 0, 10] } as Content);
        break;
      }
      case 'figure': {
        const img = images.figures.get(b.imageId);
        const stack: Content[] = [];
        if (img) stack.push({ image: img.dataUrl, fit: [W * 0.86, page.h * 0.62], alignment: 'center' });
        stack.push(
          b.link
            ? { text: b.label, link: b.link, color: LINK, decoration: 'underline', alignment: 'center', margin: [0, 6, 0, 0] }
            : { text: b.label, alignment: 'center', margin: [0, 6, 0, 0] },
        );
        content.push({ stack, unbreakable: true, margin: [0, 4, 0, 16] });
        break;
      }
      case 'attachments':
        for (const a of b.items) {
          if (a.type !== 'image') continue;
          const img = images.figures.get(a.fileId);
          if (img) content.push({ image: img.dataUrl, fit: [W, page.h - MARGIN.top - MARGIN.bottom - 10], alignment: 'center', pageBreak: 'before' });
        }
        break;
      case 'placeholder':
        break;
    }
  }

  return {
    pageSize: settings.pageSize,
    pageMargins: [MARGIN.left, MARGIN.top, MARGIN.right, MARGIN.bottom] as [number, number, number, number],
    info: { title: r.title || 'IIC Activity Report', author: 'Institution’s Innovation Council, Amrita Vishwa Vidyapeetham', creator: 'IIC Report Builder' },
    defaultStyle: { font: 'Carlito', fontSize: 11, lineHeight: 1.12 },
    styles: {
      title: { fontSize: 15, bold: true, alignment: 'center' as const, margin: [0, 10, 0, 12] as [number, number, number, number] },
      heading: { fontSize: 14, bold: true, margin: [0, 10, 0, 5] as [number, number, number, number] },
      subheading: { fontSize: 11.5, bold: true, margin: [0, 6, 0, 4] as [number, number, number, number] },
      subheadingLg: { fontSize: 13, bold: true, margin: [0, 2, 0, 6] as [number, number, number, number] },
      caption: { fontSize: 9.5, alignment: 'center' as const, color: '#333333', margin: [0, 3, 0, 0] as [number, number, number, number] },
    },
    content,
    // keep a heading with the content that follows it
    pageBreakBefore: (node: { headlineLevel?: number }, q: { getFollowingNodesOnPage: () => unknown[] }) =>
      node.headlineLevel === 1 && q.getFollowingNodesOnPage().length === 0,
  };
}

/** Builds the PDF (report + attendance annexure) and returns its bytes. */
export async function exportPdf(r: Report, settings: Settings): Promise<Uint8Array> {
  const pdfMake = await loadPdfMake();
  const dd = await buildPdfContent(r, settings);
  const doc = pdfMake.createPdf(dd as never);
  const main = new Uint8Array(await (doc as unknown as { getBuffer: () => Promise<ArrayBuffer | Uint8Array> }).getBuffer());
  const pdfs = r.attendance.list.filter((a) => a.type === 'pdf');
  if (!pdfs.length) return main;
  const { PDFDocument } = await import('pdf-lib');
  const out = await PDFDocument.load(main);
  for (const a of pdfs) {
    const f = await getFile(a.fileId);
    if (!f) continue;
    const src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}
