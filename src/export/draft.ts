// Draft files: the whole report with its photos and attachments in one .json file,
// so it can be opened on another computer or passed to a teammate.
import { uid } from '../model/factory';
import { reportFileName } from '../model/format';
import type { Report } from '../model/types';
import { getFile, putFile } from '../store/db';
import { blobToDataUrl, dataUrlToBlob } from '../store/files';
import { normalizeReport } from '../store/store';

const FORMAT = 'iic-report-builder/draft';

interface DraftFile {
  format: typeof FORMAT;
  version: 1;
  savedAt: string;
  report: Report;
  files: Record<string, { name: string; type: string; width?: number; height?: number; data: string }>;
}

export function fileIdsOf(r: Report): string[] {
  return [
    ...r.photos.list.map((p) => p.imageId),
    ...r.social.list.map((p) => p.imageId),
    ...r.attendance.list.map((a) => a.fileId),
  ].filter((x): x is string => !!x);
}

export async function draftBlob(r: Report): Promise<{ blob: Blob; name: string }> {
  const files: DraftFile['files'] = {};
  for (const id of fileIdsOf(r)) {
    const f = await getFile(id);
    if (f) files[id] = { name: f.name, type: f.type, width: f.width, height: f.height, data: await blobToDataUrl(f.blob) };
  }
  const data: DraftFile = { format: FORMAT, version: 1, savedAt: new Date().toISOString(), report: r, files };
  return {
    blob: new Blob([JSON.stringify(data)], { type: 'application/json' }),
    name: `${reportFileName(r).replace(/_Final$/, '')}_Draft.iicreport.json`,
  };
}

/** Reads a draft file and stores it as a new report (fresh ids, so nothing is overwritten). */
export async function readDraft(file: File): Promise<Report> {
  let data: DraftFile;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(`${file.name} is not a draft file from the IIC Report Builder.`);
  }
  if (data?.format !== FORMAT || !data.report) throw new Error(`${file.name} is not a draft file from the IIC Report Builder.`);
  const map = new Map<string, string>();
  for (const [oldId, f] of Object.entries(data.files ?? {})) {
    const newId = `${oldId.split('-')[0]}-${uid()}`;
    await putFile(newId, { blob: await dataUrlToBlob(f.data), name: f.name, type: f.type, width: f.width, height: f.height });
    map.set(oldId, newId);
  }
  const r = normalizeReport(data.report);
  r.id = uid();
  r.updatedAt = Date.now();
  r.photos.list.forEach((p) => { if (p.imageId) p.imageId = map.get(p.imageId) ?? null; });
  r.social.list.forEach((p) => { if (p.imageId) p.imageId = map.get(p.imageId) ?? null; });
  r.attendance.list = r.attendance.list.filter((a) => map.has(a.fileId)).map((a) => ({ ...a, fileId: map.get(a.fileId)! }));
  return r;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
