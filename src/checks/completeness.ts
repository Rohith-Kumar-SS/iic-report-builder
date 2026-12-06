// What is still missing before the report matches the template.
import { formatDuration, suggestQuarter } from '../model/format';
import type { Report, SectionId } from '../model/types';
import { textFields } from './fields';
import type { Issue, Severity } from './rules';

let seq = 0;

export function completenessIssues(r: Report): Issue[] {
  const out: Issue[] = [];
  const add = (section: SectionId, severity: Severity, label: string, message: string) =>
    out.push({ id: `c-${++seq}`, rule: 'missing', source: 'complete', severity, section, label, message });
  const s = r.session;
  const filled = (x: string) => x.trim().length > 0;

  if (!filled(r.title)) add('session', 'error', 'Title', 'Add the title of the session, as listed on the IIC portal.');
  if (!s.dates.some(Boolean)) add('session', 'error', 'Date', 'Pick the date of the activity.');
  if (s.dateMode !== 'single' && s.dates.filter(Boolean).length < 2) add('session', 'warn', 'Date', 'Add the other date, or switch to a single date.');
  if (!formatDuration(s)) add('session', 'error', 'Duration', 'Enter the duration: start and end time, number of days or hours.');
  if (!s.level) add('session', 'error', 'Level', 'Choose the activity level (1–4) as on the attendance sheet.');
  if (!s.mode) add('session', 'error', 'Mode', 'Choose Offline, Online or Hybrid.');
  if (s.mode !== 'Online' && !filled(s.venue)) add('session', 'error', 'Venue', 'Add the venue.');
  if (s.mode !== 'Offline' && !filled(s.platform)) add('session', 'error', 'Platform', 'Choose the online platform.');
  if (s.mode !== 'Offline' && !filled(s.meetingLink)) add('session', 'tip', 'Meeting link', 'Add the meeting link for online and hybrid sessions.');
  if (!s.category) add('session', 'error', 'Activity category', 'Choose the activity category.');
  if (!s.ledBy) add('session', 'error', 'Activity led by', 'Choose Institute Council or Student Council.');
  if (!s.theme) add('session', 'error', 'Theme', 'Choose the theme.');
  const q = suggestQuarter(s.dates.filter(Boolean).sort()[0] ?? '');
  if (!r.quarter) add('session', 'tip', 'Quarter', q ? `Set the quarter (${q} for this date). It starts the file name.` : 'Set the quarter. It starts the file name.');
  else if (q && q !== r.quarter) add('session', 'tip', 'Quarter', `The date falls in ${q}, but the quarter is set to ${r.quarter}.`);

  if (!filled(r.objective)) add('objective', 'error', 'Objective', 'Write the objective of the activity.');

  if (r.speakers.include) {
    const sp = r.speakers.list.filter((x) => filled(x.name));
    if (!sp.length) add('speakers', 'warn', 'Speakers', 'Add the speaker, or switch this section off if there was none.');
    r.speakers.list.forEach((x, i) => {
      if (!filled(x.name)) return;
      const n = r.speakers.list.length > 1 ? ` ${i + 1}` : '';
      if (!x.salutation) add('speakers', 'tip', `Speaker${n}`, 'Choose Dr./Mr./Ms. for the speaker.');
      if (!filled(x.designation)) add('speakers', 'warn', `Speaker${n}`, 'Add the speaker’s designation.');
      if (!filled(x.organization)) add('speakers', 'warn', `Speaker${n}`, 'Add the speaker’s organisation or institution.');
      if (!filled(x.about)) add('speakers', 'warn', `Speaker${n}`, 'Add a short profile of the speaker.');
    });
  }

  const desc = r.description.points.filter((p) => filled(p.text)).length;
  if (!desc && !filled(r.description.intro)) add('description', 'error', 'Activity description', 'Describe the activity in points.');
  else if (desc && desc < 3) add('description', 'warn', 'Activity description', 'Add more points: topics covered, demonstrations, Q&A, activities.');

  const p = r.participants;
  if (![p.students, p.staff, p.external].some(filled)) add('participants', 'error', 'Participants', 'Enter the number of students, staff and external participants.');
  for (const [k, v] of Object.entries({ Students: p.students, Staff: p.staff, External: p.external }))
    if (filled(v) && !/^\d+\+?$/.test(v.trim())) add('participants', 'warn', k, `Enter ${k.toLowerCase()} as a number.`);

  if (!r.highlights.some((x) => filled(x.text))) add('highlights', 'warn', 'Key highlights', 'Add 5–8 key highlights.');
  if (!r.outcome.points.some((x) => filled(x.text)) && !filled(r.outcome.intro)) add('outcome', 'error', 'Activity outcome', 'Write what participants gained.');
  if (r.kpi.include && !r.kpi.points.some((x) => filled(x.text)) && !r.kpi.tables.some((t) => t.rows.some((row) => row.cells.some(filled))) && !filled(r.kpi.headline))
    add('kpi', 'warn', 'KPI', 'Add the KPI results, or switch this section off.');

  const fb = r.feedback.list.filter((f) => filled(f.text));
  if (fb.length < 2) add('feedback', 'warn', 'Feedback', 'Include feedback from 2–3 participants.');
  r.feedback.list.forEach((f, i) => {
    if (filled(f.text) && !filled(f.name)) add('feedback', 'warn', `Feedback ${i + 1}`, 'Add the participant’s name.');
    if (filled(f.text) && (!f.year || !filled(f.programme))) add('feedback', 'tip', `Feedback ${i + 1}`, 'Add the year and programme, e.g. 3rd Year B.Tech CSE.');
  });

  const team = r.team.filter((m) => filled(m.name));
  if (!team.length) add('team', 'error', 'Organising team', 'Add the organising team members.');
  else if (!team.some((m) => /faculty/i.test(m.role))) add('team', 'warn', 'Organising team', 'Add the faculty coordinator.');
  r.team.forEach((m, i) => {
    if (filled(m.name) && !filled(m.role)) add('team', 'warn', `Team member ${i + 1}`, 'Choose the role in the activity.');
  });

  const photos = r.photos.list.filter((x) => x.imageId);
  if (photos.length < 4) add('photos', photos.length ? 'warn' : 'error', 'Photographs', `Add ${4 - photos.length} more photograph${4 - photos.length === 1 ? '' : 's'} (four are expected).`);
  if (photos.length && !photos.some((x) => x.geotagged)) add('photos', 'warn', 'Geotag', 'One of the photos must be geotagged. Tick the geotagged photo.');

  const posts = r.social.list.filter((x) => x.imageId);
  if (!posts.some((x) => x.kind === 'pre')) add('social', 'warn', 'Pre-activity post', 'Add a screenshot of the pre-activity announcement.');
  if (!posts.some((x) => x.kind === 'post')) add('social', 'warn', 'Post-activity post', 'Add a screenshot of the post-activity update.');
  r.social.list.forEach((x, i) => {
    if (x.imageId && !filled(x.link)) add('social', 'tip', `Post ${i + 1}`, 'Add the link to the post.');
  });

  if (!r.attendance.list.length) add('attendance', 'warn', 'Attendance', 'Upload the signed attendance sheet.');

  // placeholders left over from an activity type, like <number>
  for (const f of textFields(r)) {
    const m = /<[a-z][a-z ]{1,20}>/i.exec(f.get(r));
    if (m) add(f.section === 'extra' ? 'kpi' : f.section, 'error', f.label, `Replace ${m[0]} with the real value.`);
  }
  r.kpi.tables.forEach((t) => {
    if (t.rows.length && t.rows.every((row) => !row.cells.some(filled))) add('kpi', 'tip', t.title || 'KPI table', 'This table is empty. Fill it in or delete it.');
  });
  return out;
}

export type SectionState = 'empty' | 'partial' | 'done';

export function sectionHasContent(r: Report, id: SectionId): boolean {
  const filled = (x: string) => x.trim().length > 0;
  switch (id) {
    case 'session': return filled(r.title) || r.session.dates.some(Boolean) || filled(r.session.venue);
    case 'objective': return filled(r.objective);
    case 'speakers': return r.speakers.include && r.speakers.list.some((s) => filled(s.name));
    case 'description': return r.description.points.some((p) => filled(p.text)) || filled(r.description.intro);
    case 'participants': return [r.participants.students, r.participants.staff, r.participants.external].some(filled);
    case 'highlights': return r.highlights.some((p) => filled(p.text));
    case 'outcome': return r.outcome.points.some((p) => filled(p.text)) || filled(r.outcome.intro);
    case 'kpi': return r.kpi.include && (r.kpi.points.some((p) => filled(p.text)) || r.kpi.tables.some((t) => t.rows.some((x) => x.cells.some(filled))));
    case 'feedback': return r.feedback.list.some((f) => filled(f.text));
    case 'team': return r.team.some((m) => filled(m.name));
    case 'photos': return r.photos.list.some((p) => p.imageId);
    case 'social': return r.social.list.some((p) => p.imageId);
    case 'attendance': return r.attendance.list.length > 0;
  }
}

export function sectionStates(r: Report, issues: Issue[]): Record<SectionId, SectionState> {
  const ids: SectionId[] = ['session', 'objective', 'speakers', 'description', 'participants', 'highlights', 'outcome', 'kpi', 'feedback', 'team', 'photos', 'social', 'attendance'];
  const res = {} as Record<SectionId, SectionState>;
  for (const id of ids) {
    const optionalOff = (id === 'speakers' && !r.speakers.include) || (id === 'kpi' && !r.kpi.include);
    if (optionalOff) { res[id] = 'done'; continue; }
    const blocking = issues.some((i) => i.section === id && i.source === 'complete' && i.severity !== 'tip');
    res[id] = !sectionHasContent(r, id) ? 'empty' : blocking ? 'partial' : 'done';
  }
  return res;
}

/** 0–100, share of sections without missing items. */
export function completionScore(r: Report): number {
  const issues = completenessIssues(r);
  const states = sectionStates(r, issues);
  const vals = Object.values(states);
  return Math.round((vals.filter((v) => v === 'done').length / vals.length) * 100);
}
