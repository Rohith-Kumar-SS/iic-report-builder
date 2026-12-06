import { produce, type Draft } from 'immer';
import { create } from 'zustand';
import { blankReport, uid } from '../model/factory';
import type { Report, Settings } from '../model/types';
import { deleteReport, loadReports, loadSettings, saveReport, saveSettings } from './db';

type SaveState = 'saved' | 'saving' | 'error';

interface History {
  past: Report[];
  future: Report[];
  last: number;
}

interface State {
  loaded: boolean;
  reports: Record<string, Report>;
  settings: Settings;
  saveState: SaveState;
  savedAt: number;
  init: () => Promise<void>;
  add: (r: Report) => string;
  update: (id: string, recipe: (d: Draft<Report>) => void) => void;
  remove: (id: string) => Promise<void>;
  duplicate: (id: string) => string | null;
  undo: (id: string) => void;
  redo: (id: string) => void;
  canUndo: (id: string) => boolean;
  canRedo: (id: string) => boolean;
  setSettings: (recipe: (d: Draft<Settings>) => void) => void;
}

const history = new Map<string, History>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function hist(id: string): History {
  let h = history.get(id);
  if (!h) {
    h = { past: [], future: [], last: 0 };
    history.set(id, h);
  }
  return h;
}

export const useStore = create<State>((set, get) => {
  const persist = (r: Report, delay = 500) => {
    clearTimeout(timers.get(r.id));
    set({ saveState: 'saving' });
    timers.set(
      r.id,
      setTimeout(async () => {
        try {
          await saveReport(get().reports[r.id] ?? r);
          set({ saveState: 'saved', savedAt: Date.now() });
        } catch {
          set({ saveState: 'error' });
        }
      }, delay),
    );
  };

  return {
    loaded: false,
    reports: {},
    settings: loadSettings(),
    saveState: 'saved',
    savedAt: 0,

    init: async () => {
      if (get().loaded) return;
      try {
        const list = await loadReports();
        set({ reports: Object.fromEntries(list.map((r) => [r.id, r])), loaded: true });
      } catch {
        set({ loaded: true });
      }
    },

    add: (r) => {
      const report = { ...r, id: r.id || uid(), updatedAt: Date.now() };
      set((s) => ({ reports: { ...s.reports, [report.id]: report } }));
      persist(report, 0);
      return report.id;
    },

    update: (id, recipe) => {
      const cur = get().reports[id];
      if (!cur) return;
      const next = produce(cur, (d) => {
        recipe(d);
        d.updatedAt = Date.now();
      });
      if (next === cur) return;
      const h = hist(id);
      const now = Date.now();
      if (now - h.last > 700) {
        h.past.push(cur);
        if (h.past.length > 80) h.past.shift();
      }
      h.last = now;
      h.future = [];
      set((s) => ({ reports: { ...s.reports, [id]: next } }));
      persist(next);
    },

    remove: async (id) => {
      clearTimeout(timers.get(id));
      history.delete(id);
      set((s) => {
        const reports = { ...s.reports };
        delete reports[id];
        return { reports };
      });
      await deleteReport(id);
    },

    duplicate: (id) => {
      const cur = get().reports[id];
      if (!cur) return null;
      const copy: Report = {
        ...structuredClone(cur),
        id: uid(),
        title: cur.title ? `${cur.title} (copy)` : '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        fileName: '',
      };
      return get().add(copy);
    },

    undo: (id) => {
      const h = hist(id);
      const prev = h.past.pop();
      const cur = get().reports[id];
      if (!prev || !cur) return;
      h.future.push(cur);
      h.last = 0;
      set((s) => ({ reports: { ...s.reports, [id]: prev } }));
      persist(prev);
    },

    redo: (id) => {
      const h = hist(id);
      const nxt = h.future.pop();
      const cur = get().reports[id];
      if (!nxt || !cur) return;
      h.past.push(cur);
      h.last = 0;
      set((s) => ({ reports: { ...s.reports, [id]: nxt } }));
      persist(nxt);
    },

    canUndo: (id) => hist(id).past.length > 0,
    canRedo: (id) => hist(id).future.length > 0,

    setSettings: (recipe) => {
      const next = produce(get().settings, recipe);
      saveSettings(next);
      set({ settings: next });
    },
  };
});

/** Fill in fields added in later versions so older drafts keep opening. */
export function normalizeReport(r: Partial<Report>): Report {
  const base = blankReport(r.preset ?? 'blank');
  return {
    ...base,
    ...r,
    session: { ...base.session, ...(r.session ?? {}) },
    speakers: { ...base.speakers, ...(r.speakers ?? {}) },
    description: { ...base.description, ...(r.description ?? {}) },
    participants: { ...base.participants, ...(r.participants ?? {}) },
    outcome: { ...base.outcome, ...(r.outcome ?? {}) },
    kpi: { ...base.kpi, ...(r.kpi ?? {}) },
    feedback: { ...base.feedback, ...(r.feedback ?? {}) },
    photos: { ...base.photos, ...(r.photos ?? {}) },
    social: { ...base.social, ...(r.social ?? {}) },
    attendance: { ...base.attendance, ...(r.attendance ?? {}) },
    newPage: { ...base.newPage, ...(r.newPage ?? {}) },
    extras: r.extras ?? [],
    team: r.team ?? base.team,
    highlights: r.highlights ?? base.highlights,
    version: 1,
  } as Report;
}
