// Word export with docx.js, laid out like the IIC 8.0 template (Letter, Calibri, 10440-twip tables).
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, ImageRun, LevelFormat, LineRuleType, Packer, Paragraph, ShadingType, Tab,
  Table, TableCell, TableLayoutType, TableRow, TabStopType, TextRun, VerticalAlign, WidthType,
  type IRunOptions, type ParagraphChild,
} from 'docx';
import amritaLogo from '../assets/amrita-logo.png';
import iicLogo from '../assets/iic-logo.png';
import { buildDoc, type Para } from '../model/doc';
import type { Report, Settings } from '../model/types';
import { getFile } from '../store/db';
import { collectImages, PHOTO_ASPECT } from './pdf';
import { pdfToImages } from './pdfPages';

const TW = 1440; // twips per inch
const PX = 96; // docx image units per inch
const PAGE = { LETTER: { w: 12240, h: 15840 }, A4: { w: 11906, h: 16838 } };
const MARGIN = { top: 720, right: 900, bottom: 792, left: 900 };
const SHADE_LABEL = 'E7E6E6';
const SHADE_HEAD = 'BFBFBF';
const FONT = 'Calibri';

const border = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const borders = { top: border, bottom: border, left: border, right: border };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };

function children(p: Para, base: Partial<IRunOptions> = {}): ParagraphChild[] {
  return p.flatMap((r): ParagraphChild[] => {
    const lines = r.text.split('\n');
    const runOpts = (text: string, i: number): IRunOptions => ({
      ...base,
      text,
      bold: r.bold || base.bold,
      italics: r.italic,
      superScript: r.sup,
      break: i > 0 ? 1 : undefined,
      font: FONT,
    });
    if (r.link)
      return [new ExternalHyperlink({ link: r.link, children: [new TextRun({ ...runOpts(r.text, 0), color: '0563C1', underline: {} })] })];
    return lines.map((t, i) => new TextRun(runOpts(t, i)));
  });
}

async function fetchBytes(url: string) {
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

function cell(p: Para, opts: { width: number; fill?: string; bold?: boolean; size?: number; align?: 'left' | 'center' | 'justify'; padY?: number }) {
  return new TableCell({
    width: { size: opts.width, type: WidthType.DXA },
    borders,
    shading: opts.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: opts.padY ?? 60, bottom: opts.padY ?? 60, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: opts.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: children(p, { bold: opts.bold, size: opts.size ?? 20 }),
      }),
    ],
  });
}

function scaleWidths(weights: number[], total: number) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const w = weights.map((x) => Math.floor((x / sum) * total));
  w[w.length - 1] += total - w.reduce((a, b) => a + b, 0);
  return w;
}

export async function exportDocx(r: Report, settings: Settings): Promise<Blob> {
  const blocks = buildDoc(r, { mode: 'export', justify: settings.justify });
  const page = PAGE[settings.pageSize];
  const W = page.w - MARGIN.left - MARGIN.right;
  const Win = W / TW;
  const images = await collectImages(blocks, r.photos.crop);
  const [amrita, iic] = await Promise.all([fetchBytes(amritaLogo), fetchBytes(iicLogo)]);
  const body: (Paragraph | Table)[] = [];
  const spacers = new Set<Paragraph>();
  const spacer = (after: number) => {
    const p = new Paragraph({ spacing: { after }, children: [] });
    spacers.add(p);
    return p;
  };
  const justify = settings.justify ? AlignmentType.JUSTIFIED : AlignmentType.LEFT;
  let listInstance = 0;

  for (const b of blocks) {
    switch (b.t) {
      case 'logos':
        body.push(
          new Paragraph({
            indent: { left: Math.round(0.28 * TW) },
            tabStops: [{ type: TabStopType.RIGHT, position: W - Math.round(0.3 * TW) }],
            spacing: { after: 200 },
            children: [
              new ImageRun({ type: 'png', data: amrita, transformation: { width: 4.3 * PX, height: (4.3 * PX * 157) / 836 } }),
              new TextRun({ children: [new Tab()] }),
              new ImageRun({ type: 'png', data: iic, transformation: { width: 1.78 * PX, height: (1.78 * PX * 443) / 1024 } }),
            ],
          }),
        );
        break;
      case 'title':
        body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 240 }, children: [new TextRun({ text: b.text, bold: true, size: 30, font: FONT })] }));
        break;
      case 'heading':
        body.push(
          new Paragraph({
            style: 'IICHeading',
            pageBreakBefore: !!b.newPage,
            children: [new TextRun({ text: b.text })],
          }),
        );
        break;
      case 'subheading':
        body.push(new Paragraph({ keepNext: true, spacing: { before: 100, after: 80 }, children: [new TextRun({ text: b.text, bold: true, size: b.size === 'lg' ? 26 : 23, font: FONT })] }));
        break;
      case 'kv': {
        const [a, c] = scaleWidths([2405, 8035], W);
        body.push(
          new Table({
            width: { size: W, type: WidthType.DXA },
            columnWidths: [a, c],
            layout: TableLayoutType.FIXED,
            rows: b.rows.map((row) => new TableRow({ cantSplit: true, children: [cell([{ text: row.label }], { width: a, fill: SHADE_LABEL, bold: true }), cell(row.value, { width: c })] })),
          }),
          spacer(80),
        );
        break;
      }
      case 'table': {
        const widths = scaleWidths(b.widths, W);
        const head = new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: b.head.map((h, i) => cell([{ text: h }], { width: widths[i], fill: b.headShade === 'head' ? SHADE_HEAD : SHADE_LABEL, bold: true, align: b.headAlign ?? 'center', padY: b.big ? 100 : 60 })),
        });
        const rows = b.rows.map(
          (row) =>
            new TableRow({
              cantSplit: true,
              children: row.map((c, i) => cell(c, { width: widths[i], align: b.align?.[i] === 'center' ? 'center' : 'left', size: b.big ? 28 : 20, fill: b.firstColShade && i === 0 ? SHADE_LABEL : undefined, padY: b.big ? 160 : 60 })),
            }),
        );
        body.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, rows: [head, ...rows] }), spacer(80));
        break;
      }
      case 'para':
        body.push(new Paragraph({ alignment: b.align === 'center' ? AlignmentType.CENTER : b.align === 'left' ? AlignmentType.LEFT : justify, spacing: { after: 120 }, children: children(b.runs) }));
        break;
      case 'list': {
        let lastTop = true;
        for (const it of b.items) {
          if (it.level === 1 && lastTop) listInstance += 1;
          lastTop = it.level === 0;
          body.push(
            new Paragraph({
              alignment: justify,
              numbering: it.level === 1 ? { reference: 'iic-list', level: 1, instance: listInstance } : { reference: 'iic-list', level: 0 },
              spacing: { after: 80 },
              children: children(it.runs),
            }),
          );
        }
        body.push(spacer(60));
        break;
      }
      case 'feedback':
        for (const f of b.items) {
          body.push(new Paragraph({ keepNext: true, spacing: { before: 80, after: 20 }, children: children(f.head, { bold: true }) }));
          body.push(new Paragraph({ alignment: justify, spacing: { after: 100 }, children: children(f.text) }));
        }
        break;
      case 'photos': {
        const gap = 0.2 * TW;
        const cw = Math.floor((W - gap) / 2);
        const wIn = cw / TW - 0.1;
        const cellFor = (id?: string, caption?: string) => {
          const img = id ? images.photos.get(id) : undefined;
          const kids: Paragraph[] = [];
          if (img) {
            const w = wIn * PX;
            const h = b.crop ? w / PHOTO_ASPECT : Math.min((w * img.height) / img.width, (wIn / PHOTO_ASPECT) * PX * 1.4);
            const ww = b.crop ? w : (h * img.width) / img.height;
            kids.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: 'jpg', data: img.dataUrl, transformation: { width: ww, height: h } })] }));
          }
          if (b.captions && caption) kids.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40 }, children: [new TextRun({ text: caption, size: 19, font: FONT })] }));
          if (!kids.length) kids.push(new Paragraph({ children: [] }));
          return new TableCell({ width: { size: cw, type: WidthType.DXA }, borders: noBorders, margins: { top: 60, bottom: 120, left: 0, right: 0 }, children: kids });
        };
        const rows: TableRow[] = [];
        for (let i = 0; i < b.items.length; i += 2) {
          const a = b.items[i];
          const c = b.items[i + 1];
          rows.push(new TableRow({ cantSplit: true, children: [cellFor(a.imageId, a.caption), new TableCell({ width: { size: gap, type: WidthType.DXA }, borders: noBorders, children: [new Paragraph({ children: [] })] }), cellFor(c?.imageId, c?.caption)] }));
        }
        body.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [cw, gap, cw], layout: TableLayoutType.FIXED, borders: noBorders, rows }));
        break;
      }
      case 'figure': {
        const img = images.figures.get(b.imageId);
        if (img) {
          const maxW = Win * 0.86 * PX;
          const maxH = (page.h / TW) * 0.6 * PX;
          const s = Math.min(maxW / img.width, maxH / img.height);
          body.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 60 }, children: [new ImageRun({ type: 'jpg', data: img.dataUrl, transformation: { width: img.width * s, height: img.height * s } })] }));
        }
        body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 240 }, children: children([{ text: b.label, link: b.link || undefined }]) }));
        break;
      }
      case 'attachments': {
        const maxW = Win * PX;
        const maxH = ((page.h - MARGIN.top - MARGIN.bottom) / TW) * PX - 30;
        for (const a of b.items) {
          let pages: { dataUrl: string; width: number; height: number }[] = [];
          if (a.type === 'image') {
            const img = images.figures.get(a.fileId);
            if (img) pages = [img];
          } else {
            const f = await getFile(a.fileId);
            if (f) pages = await pdfToImages(await f.blob.arrayBuffer());
          }
          for (const p of pages) {
            const s = Math.min(maxW / p.width, maxH / p.height);
            body.push(new Paragraph({ pageBreakBefore: true, alignment: AlignmentType.CENTER, children: [new ImageRun({ type: 'jpg', data: p.dataUrl, transformation: { width: p.width * s, height: p.height * s } })] }));
          }
        }
        break;
      }
      case 'placeholder':
        break;
    }
  }

  // Word needs a paragraph after a closing table. Keep it 1 pt high so it can never spill onto a blank page.
  const last = body[body.length - 1];
  if (last instanceof Paragraph && spacers.has(last)) body.pop();
  body.push(new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, run: { size: 2 }, children: [] }));

  const doc = new Document({
    creator: 'IIC Report Builder',
    title: r.title || 'IIC Activity Report',
    styles: {
      default: { document: { run: { font: FONT, size: 22 } } },
      paragraphStyles: [
        {
          id: 'IICHeading',
          name: 'IIC Heading',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { font: FONT, size: 28, bold: true, color: '000000' },
          paragraph: { keepNext: true, keepLines: true, spacing: { before: 240, after: 100 }, outlineLevel: 0 },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: 'iic-list',
          levels: [
            { level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } },
            { level: 1, format: LevelFormat.DECIMAL, text: '%2.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1440, hanging: 360 } } } },
          ],
        },
      ],
    },
    sections: [
      {
        properties: { page: { size: { width: page.w, height: page.h }, margin: MARGIN } },
        children: body,
      },
    ],
  });
  return Packer.toBlob(doc);
}
