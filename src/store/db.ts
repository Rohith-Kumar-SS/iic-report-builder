// Browser storage (IndexedDB). Reports, uploaded files and settings never leave the computer.
import { createStore, del, entries, get, set, keys } from 'idb-keyval';
import { DEFAULT_SETTINGS, type Report, type Settings } from '../model/types';

const reportsDb = createStore('iic-report-builder', 'reports');
const filesDb = createStore('iic-report-builder-files', 'files');
const SETTINGS_KEY = 'iic-report-builder:settings';

export async function loadReports(): Promise<Report[]> {
  const all = await entries<string, Report>(reportsDb);
  return all.map(([, r]) => r).filter((r) => r && r.version === 1);
}

export const saveReport = (r: Report) => set(r.id, r, reportsDb);
export const deleteReport = (id: string) => del(id, reportsDb);

export interface StoredFile {
  blob: Blob;
  name: string;
  type: string;
  width?: number;
  height?: number;
}

export const putFile = (id: string, f: StoredFile) => set(id, f, filesDb);
export const getFile = (id: string) => get<StoredFile>(id, filesDb);
export const deleteFile = (id: string) => del(id, filesDb);
export const fileKeys = () => keys<string>(filesDb);

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}
