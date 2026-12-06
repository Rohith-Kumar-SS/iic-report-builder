// Every free-text field in a report, with a way to read and write it. The checks work on this list.
import type { Draft } from 'immer';
import type { Point, Report, SectionId } from '../model/types';

export type FieldKind = 'prose' | 'point' | 'title' | 'name' | 'short' | 'link';

export interface TextField {
  key: string;
  section: SectionId | 'extra';
  label: string;
  kind: FieldKind;
  /** list key: points of the same list share it (for consistency checks) */
  list?: string;
  get: (r: Report | Draft<Report>) => string;
  set: (d: Draft<Report>, v: string) => void;
}

function pointFields(
  out: TextField[],
  section: TextField['section'],
  label: string,
  listKey: string,
  pick: (r: Report | Draft<Report>) => Point[] | undefined,
  pts: Point[],
) {
  pts.forEach((p, i) => {
    out.push({
      key: `${listKey}:${p.id}`,
      section,
      label: `${label}, point ${i + 1}`,
      kind: 'point',
      list: listKey,
      get: (r) => pick(r)?.find((x) => x.id === p.id)?.text ?? '',
      set: (d, v) => {
        const x = pick(d)?.find((y) => y.id === p.id);
        if (x) x.text = v;
      },
    });
  });
}

export function textFields(r: Report): TextField[] {
  const out: TextField[] = [];
  out.push({ key: 'title', section: 'session', label: 'Title', kind: 'title', get: (x) => x.title, set: (d, v) => { d.title = v; } });
  out.push({ key: 'objective', section: 'objective', label: 'Objective', kind: 'prose', get: (x) => x.objective, set: (d, v) => { d.objective = v; } });
  if (r.session.mode !== 'Offline')
    out.push({ key: 'meetingLink', section: 'session', label: 'Meeting link', kind: 'link', get: (x) => x.session.meetingLink, set: (d, v) => { d.session.meetingLink = v; } });

  if (r.speakers.include)
    r.speakers.list.forEach((s, i) => {
      const find = (x: Report | Draft<Report>) => x.speakers.list.find((y) => y.id === s.id);
      const n = r.speakers.list.length > 1 ? ` ${i + 1}` : '';
      out.push({ key: `spk-name:${s.id}`, section: 'speakers', label: `Speaker${n} name`, kind: 'name', get: (x) => find(x)?.name ?? '', set: (d, v) => { const y = find(d); if (y) y.name = v; } });
      out.push({ key: `spk-desig:${s.id}`, section: 'speakers', label: `Speaker${n} designation`, kind: 'short', get: (x) => find(x)?.designation ?? '', set: (d, v) => { const y = find(d); if (y) y.designation = v; } });
      out.push({ key: `spk-org:${s.id}`, section: 'speakers', label: `Speaker${n} organisation`, kind: 'short', get: (x) => find(x)?.organization ?? '', set: (d, v) => { const y = find(d); if (y) y.organization = v; } });
      out.push({ key: `spk-about:${s.id}`, section: 'speakers', label: `About speaker${n}`, kind: 'prose', get: (x) => find(x)?.about ?? '', set: (d, v) => { const y = find(d); if (y) y.about = v; } });
    });

  out.push({ key: 'desc-intro', section: 'description', label: 'Description intro', kind: 'prose', get: (x) => x.description.intro, set: (d, v) => { d.description.intro = v; } });
  pointFields(out, 'description', 'Activity description', 'desc', (x) => x.description.points, r.description.points);
  out.push({ key: 'part-note', section: 'participants', label: 'Participant note', kind: 'prose', get: (x) => x.participants.note, set: (d, v) => { d.participants.note = v; } });
  pointFields(out, 'highlights', 'Key highlights', 'hl', (x) => x.highlights, r.highlights);
  out.push({ key: 'out-intro', section: 'outcome', label: 'Outcome intro', kind: 'prose', get: (x) => x.outcome.intro, set: (d, v) => { d.outcome.intro = v; } });
  pointFields(out, 'outcome', 'Activity outcome', 'out', (x) => x.outcome.points, r.outcome.points);

  if (r.kpi.include) {
    out.push({ key: 'kpi-head', section: 'kpi', label: 'KPI headline', kind: 'title', get: (x) => x.kpi.headline, set: (d, v) => { d.kpi.headline = v; } });
    pointFields(out, 'kpi', 'KPI', 'kpi', (x) => x.kpi.points, r.kpi.points);
    out.push({ key: 'kpi-note', section: 'kpi', label: 'KPI note', kind: 'prose', get: (x) => x.kpi.note, set: (d, v) => { d.kpi.note = v; } });
  }

  r.feedback.list.forEach((f, i) => {
    const find = (x: Report | Draft<Report>) => x.feedback.list.find((y) => y.id === f.id);
    out.push({ key: `fb-name:${f.id}`, section: 'feedback', label: `Feedback ${i + 1} name`, kind: 'name', get: (x) => find(x)?.name ?? '', set: (d, v) => { const y = find(d); if (y) y.name = v; } });
    out.push({ key: `fb-text:${f.id}`, section: 'feedback', label: `Feedback ${i + 1}`, kind: 'prose', get: (x) => find(x)?.text ?? '', set: (d, v) => { const y = find(d); if (y) y.text = v; } });
  });

  r.team.forEach((m, i) => {
    const find = (x: Report | Draft<Report>) => x.team.find((y) => y.id === m.id);
    out.push({ key: `team-name:${m.id}`, section: 'team', label: `Team member ${i + 1} name`, kind: 'name', get: (x) => find(x)?.name ?? '', set: (d, v) => { const y = find(d); if (y) y.name = v; } });
  });

  r.social.list.forEach((p, i) => {
    const find = (x: Report | Draft<Report>) => x.social.list.find((y) => y.id === p.id);
    out.push({ key: `post-link:${p.id}`, section: 'social', label: `Post ${i + 1} link`, kind: 'link', get: (x) => find(x)?.link ?? '', set: (d, v) => { const y = find(d); if (y) y.link = v; } });
  });

  r.extras.forEach((e) => {
    const find = (x: Report | Draft<Report>) => x.extras.find((y) => y.id === e.id);
    const name = e.title.trim() || 'Additional section';
    if (e.kind === 'text')
      out.push({ key: `extra-text:${e.id}`, section: 'extra', label: name, kind: 'prose', get: (x) => find(x)?.text ?? '', set: (d, v) => { const y = find(d); if (y) y.text = v; } });
    if (e.kind === 'points') pointFields(out, 'extra', name, `extra:${e.id}`, (x) => find(x)?.points, e.points);
  });
  return out;
}

/** Proper nouns typed into the report, so the grammar checker does not flag them as spelling mistakes. */
export function namesInReport(r: Report): string[] {
  const words = new Set<string>();
  const add = (s: string) => s.split(/[\s,.;:()/–-]+/).forEach((w) => w.length > 1 && words.add(w.toLowerCase()));
  r.speakers.list.forEach((s) => { add(s.name); add(s.organization); });
  r.feedback.list.forEach((f) => add(f.name));
  r.team.forEach((m) => { add(m.name); add(m.detail); });
  add(r.session.venue);
  r.kpi.tables.forEach((t) => t.rows.forEach((row) => row.cells.forEach(add)));
  return [...words];
}
