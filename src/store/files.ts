// Uploads: photos are resized in the browser so drafts stay small, PDFs are kept as they are.
import { uid } from '../model/factory';
import { getFile, putFile, type StoredFile } from './db';

const MAX_EDGE = 1800;

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(url: string): Promise<Blob> {
  const r = await fetch(url);
  return r.blob();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('This file could not be read as an image.'));
    img.src = src;
  });
}

/** True when a JPEG carries GPS coordinates in its EXIF block. */
export async function hasGps(file: Blob): Promise<boolean> {
  if (!/jpe?g/i.test(file.type)) return false;
  const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  if (buf.getUint16(0) !== 0xffd8) return false;
  let off = 2;
  while (off + 4 < buf.byteLength) {
    const marker = buf.getUint16(off);
    const len = buf.getUint16(off + 2);
    if (marker === 0xffe1 && buf.getUint32(off + 4) === 0x45786966) {
      const tiff = off + 10;
      const little = buf.getUint16(tiff) === 0x4949;
      const u16 = (o: number) => buf.getUint16(o, little);
      const u32 = (o: number) => buf.getUint32(o, little);
      const ifd0 = tiff + u32(tiff + 4);
      const count = u16(ifd0);
      for (let i = 0; i < count; i++) {
        const e = ifd0 + 2 + i * 12;
        if (e + 12 > buf.byteLength) break;
        if (u16(e) === 0x8825) {
          const gps = tiff + u32(e + 8);
          if (gps + 2 > buf.byteLength) return false;
          const n = u16(gps);
          for (let j = 0; j < n; j++) if (u16(gps + 2 + j * 12) === 0x0002) return true; // GPSLatitude
          return false;
        }
      }
      return false;
    }
    if ((marker & 0xff00) !== 0xff00) break;
    off += 2 + len;
  }
  return false;
}

export interface SavedImage {
  id: string;
  gps: boolean;
}

/** Resize, re-encode and store an uploaded image. Returns the new file id. */
export async function saveImage(file: File): Promise<SavedImage> {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image. Use JPG or PNG.`);
  const gps = await hasGps(file).catch(() => false);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob: Blob = await new Promise((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not compress the image.'))), 'image/jpeg', 0.86),
    );
    const id = `img-${uid()}`;
    await putFile(id, { blob, name: file.name, type: 'image/jpeg', width: w, height: h });
    return { id, gps };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function savePdf(file: File): Promise<{ id: string; pages: number }> {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) throw new Error(`${file.name} is not a PDF.`);
  const { PDFDocument } = await import('pdf-lib');
  const bytes = await file.arrayBuffer();
  let pages = 1;
  try {
    pages = (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
  } catch {
    throw new Error(`${file.name} could not be opened. Save it again as a normal PDF and retry.`);
  }
  const id = `pdf-${uid()}`;
  await putFile(id, { blob: new Blob([bytes], { type: 'application/pdf' }), name: file.name, type: 'application/pdf' });
  return { id, pages };
}

// Object URLs for previews, cached per file id.
const urlCache = new Map<string, Promise<string | null>>();

export function fileUrl(id: string): Promise<string | null> {
  let p = urlCache.get(id);
  if (!p) {
    p = getFile(id).then((f) => (f ? URL.createObjectURL(f.blob) : null));
    urlCache.set(id, p);
  }
  return p;
}

export async function fileInfo(id: string): Promise<StoredFile | undefined> {
  return getFile(id);
}

/** Image cropped to a fixed aspect (centre crop) or as-is, as a JPEG data URL with its size. */
export async function imageForExport(
  id: string,
  aspect: number | null,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const f = await getFile(id);
  if (!f) return null;
  const url = URL.createObjectURL(f.blob);
  try {
    const img = await loadImage(url);
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (aspect) {
      const cur = sw / sh;
      if (cur > aspect) { sw = Math.round(sh * aspect); sx = Math.round((img.naturalWidth - sw) / 2); }
      else { sh = Math.round(sw / aspect); sy = Math.round((img.naturalHeight - sh) / 2); }
    }
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    canvas.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.88), width: sw, height: sh };
  } finally {
    URL.revokeObjectURL(url);
  }
}
