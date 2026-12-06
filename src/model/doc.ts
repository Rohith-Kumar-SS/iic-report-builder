// Turns a Report into a neutral list of blocks. The HTML preview, the PDF writer and the
// Word writer all walk this same list, so the three outputs cannot drift apart.

import {
  feedbackHead, formatDates, formatDuration, formatVenue, fullName, memberLine, parseInline, plainText,
  type Run, venueLabel,
} from './format';
import { POST_KINDS, SECTIONS, sectionMeta } from './options';
import type { Attachment, Point, Report, SectionId, TableData } from './types';

export type { Run };
export type Para = Run[];

export type Shade = 'label' | 'head';

export type Block = { section: SectionId | `extra:${string}` } & (
  | { t: 'logos' }
  | { t: 'title'; text: string }
  | { t: 'heading'; text: string; newPage?: boolean }
  | { t: 'subheading'; text: string; size?: 'lg' | 'sm' }
  | { t: 'kv'; rows: { label: string; value: Para }[] }
  | {
      t: 'table';
      head: string[];
      widths: number[];
      rows: Para[][];
      align?: ('left' | 'center')[];
      headShade: Shade;
      firstColShade?: boolean;
      big?: boolean;
      headAlign?: 'left' | 'center';
    }
  | { t: 'para'; runs: Para; align?: 'justify' | 'left' | 'center' }
  | { t: 'list'; items: { runs: Para; level: 0 | 1; n?: number }[] }
  | { t: 'feedback'; items: { head: Para; text: Para }[] }
  | { t: 'photos'; items: { imageId: string; caption: string }[]; crop: boolean; captions: boolean }
  | { t: 'figure'; imageId: string; label: string; link: string }
  | { t: 'attachments'; items: Attachment[] }
  | { t: 'placeholder'; text: string }
);

export interface DocOptions {
  mode: 'preview' | 'export';
  justify: boolean;
}

const txt = (s: string): Para => (s ? [{ text: s }] : []);
const has = (s: string | undefined | null) => !!s && s.trim().length > 0;

function listItems(pts: Point[]) {
  let n = 0;
  return pts
    .filter((p) => has(p.text))
    .map((p) => {
      if (p.level === 1) n += 1;
      else n = 0;
      return { runs: parseInline(p.text.trim()), level: p.level, n: p.level === 1 ? n : undefined };
    });
}

function tableBlock(section: Block['section'], t: TableData): Block | null {
  const rows = t.rows.filter((r) => r.cells.some(has));
  if (!rows.length) return null;
  const head = (t.numbered ? ['S.No'] : []).concat(t.columns.map((c) => c.label));
  const widths = (t.numbered ? [0.7] : []).concat(t.columns.map((c) => c.width || 1));
  return {
    section,
    t: 'table',
    head,
    widths,
    headShade: 'label',
    headAlign: 'left',
    rows: rows.map((r, i) =>
      (t.numbered ? [txt(String(i + 1))] : []).concat(
        t.columns.map((_, ci) => parseInline((r.cells[ci] ?? '').trim())),
      ),
    ),
  };
}

export function sectionHeading(r: Report, id: SectionId): string {
  if (id === 'speakers') return r.speakers.heading || sectionMeta(id).heading;
  if (id === 'feedback') return r.feedback.heading || sectionMeta(id).heading;
  if (id === 'photos') return r.photos.heading || sectionMeta(id).heading;
  if (id === 'social') return r.social.heading || sectionMeta(id).heading;
  return sectionMeta(id).heading;
}

export function buildDoc(r: Report, o: DocOptions): Block[] {
  const out: Block[] = [];
  const preview = o.mode === 'preview';
  const align = o.justify ? 'justify' : 'left';
  const ph = (section: SectionId, text: string) => {
    if (preview) out.push({ section, t: 'placeholder', text });
  };
  const heading = (section: SectionId) =>
    out.push({ section, t: 'heading', text: sectionHeading(r, section), newPage: !!r.newPage[section] });

  out.push({ section: 'session', t: 'logos' });
  if (has(r.title)) out.push({ section: 'session', t: 'title', text: plainText(r.title.trim()) });
  else if (preview) out.push({ section: 'session', t: 'placeholder', text: 'Title of the Session' });

  for (const meta of SECTIONS) {
    const id = meta.id;
    const before = out.length;
    switch (id) {
      case 'session': {
        const s = r.session;
        heading(id);
        const rows: { label: string; value: Para }[] = [
          { label: 'Date', value: txt(formatDates(s)) },
          { label: 'Duration', value: txt(formatDuration(s)) },
          { label: 'Level', value: txt(s.level ? `Level ${s.level}` : '') },
          { label: 'Mode', value: txt(s.mode) },
          { label: venueLabel(s), value: txt(formatVenue(s)) },
        ];
        if (s.mode !== 'Offline' && has(s.meetingLink))
          rows.push({ label: 'Meeting Link', value: [{ text: s.meetingLink.trim(), link: s.meetingLink.trim() }] });
        rows.push(
          { label: 'Activity Category', value: txt(s.category) },
          { label: 'Activity Led by', value: txt(s.ledBy) },
          { label: 'Theme', value: txt(s.theme) },
        );
        out.push({ section: id, t: 'kv', rows });
        break;
      }
      case 'objective':
        heading(id);
        if (has(r.objective))
          for (const para of r.objective.trim().split(/\n\s*\n/))
            out.push({ section: id, t: 'para', runs: parseInline(para.replace(/\s*\n\s*/g, ' ')), align });
        else ph(id, 'Purpose of the activity and why it was organised (4–5 lines).');
        break;
      case 'speakers': {
        if (!r.speakers.include) break;
        const list = r.speakers.list.filter((s) => has(s.name) || has(s.designation) || has(s.about));
        heading(id);
        if (list.length === 1) {
          const s = list[0];
          out.push({
            section: id,
            t: 'kv',
            rows: [
              { label: 'Name of the Speaker', value: txt(fullName(s)) },
              { label: 'Designation', value: txt(s.designation.trim()) },
              { label: 'Organization/Institution', value: txt(s.organization.trim()) },
              { label: 'Brief about Speaker', value: parseInline(s.about.trim()) },
            ],
          });
        } else if (list.length > 1) {
          out.push({
            section: id,
            t: 'table',
            head: ['Name of the Speaker', 'Designation', 'Organization/Institution', 'Brief about Expert/Speaker'],
            widths: [2.4, 2, 2.4, 3],
            headShade: 'head',
            headAlign: 'center',
            firstColShade: true,
            align: ['left', 'center', 'center', 'left'],
            rows: list.map((s, i) => [
              r.speakers.numbered
                ? [{ text: `Speaker ${i + 1} -`, bold: true }, { text: `\n${fullName(s)}` }]
                : txt(fullName(s)),
              txt(s.designation.trim()),
              txt(s.organization.trim()),
              parseInline(s.about.trim()),
            ]),
          });
        } else ph(id, 'Name, designation, organisation and a short profile of each speaker.');
        break;
      }
      case 'description': {
        heading(id);
        if (has(r.description.intro)) out.push({ section: id, t: 'para', runs: parseInline(r.description.intro.trim()), align });
        const items = listItems(r.description.points);
        if (items.length) out.push({ section: id, t: 'list', items });
        if (!items.length && !has(r.description.intro))
          ph(id, 'How the session started, key topics, demonstrations, Q&A and activities, as points.');
        break;
      }
      case 'participants': {
        const p = r.participants;
        heading(id);
        out.push({
          section: id,
          t: 'table',
          head: ['No. of Student Participation', 'No. of Staff Participation', 'No. of External Participation'],
          widths: [1, 1, 1],
          headShade: 'label',
          headAlign: 'center',
          big: true,
          align: ['center', 'center', 'center'],
          rows: [[txt(p.students.trim() || (preview ? '–' : '0')), txt(p.staff.trim() || (preview ? '–' : '0')), txt(p.external.trim() || (preview ? '–' : '0'))]],
        });
        if (has(p.note)) out.push({ section: id, t: 'para', runs: parseInline(p.note.trim()), align });
        break;
      }
      case 'highlights': {
        heading(id);
        const items = listItems(r.highlights);
        if (items.length) out.push({ section: id, t: 'list', items });
        else ph(id, 'The most important moments and insights, in 5–8 short points.');
        break;
      }
      case 'outcome': {
        heading(id);
        if (has(r.outcome.intro)) out.push({ section: id, t: 'para', runs: parseInline(r.outcome.intro.trim()), align });
        const items = listItems(r.outcome.points);
        if (items.length) out.push({ section: id, t: 'list', items });
        if (!items.length && !has(r.outcome.intro)) ph(id, 'What participants gained, aligned with the KPIs on the IIC portal.');
        break;
      }
      case 'kpi': {
        if (!r.kpi.include) break;
        heading(id);
        if (has(r.kpi.headline)) out.push({ section: id, t: 'subheading', text: plainText(r.kpi.headline.trim()), size: 'lg' });
        const items = listItems(r.kpi.points);
        if (items.length) out.push({ section: id, t: 'list', items });
        for (const t of r.kpi.tables) {
          const b = tableBlock(id, t);
          if (!b) continue;
          if (has(t.title)) out.push({ section: id, t: 'subheading', text: t.title.trim(), size: 'sm' });
          out.push(b);
        }
        if (has(r.kpi.note)) out.push({ section: id, t: 'para', runs: parseInline(r.kpi.note.trim()), align });
        if (out.length === before + 1) ph(id, 'Counts and results that match the KPIs on the IIC portal.');
        break;
      }
      case 'feedback': {
        heading(id);
        const items = r.feedback.list
          .filter((f) => has(f.text) || has(f.name))
          .map((f) => ({ head: parseInline(feedbackHead(f), { ordinals: true }).map((x) => ({ ...x, bold: true })), text: parseInline(f.text.trim()) }));
        if (items.length) out.push({ section: id, t: 'feedback', items });
        else ph(id, 'Two or three participants’ feedback, with name, year and programme.');
        break;
      }
      case 'team': {
        heading(id);
        const rows = r.team.filter((m) => has(m.name) || has(m.detail));
        if (rows.length)
          out.push({
            section: id,
            t: 'table',
            head: ['Role in Activity', 'Full Name'],
            widths: [3.6, 6.4],
            headShade: 'label',
            headAlign: 'center',
            rows: rows.map((m) => [txt(m.role.trim()), parseInline(memberLine(m), { ordinals: true })]),
          });
        else ph(id, 'Faculty coordinator, student coordinators, event manager, social media coordinator.');
        break;
      }
      case 'photos': {
        const items = r.photos.list.filter((p) => p.imageId).map((p) => ({ imageId: p.imageId!, caption: p.caption.trim() }));
        heading(id);
        if (items.length) out.push({ section: id, t: 'photos', items, crop: r.photos.crop, captions: r.photos.showCaptions });
        else ph(id, 'Four photographs: banner, dais or screen, participants, a candid moment. One geotagged.');
        break;
      }
      case 'social': {
        const posts = r.social.list.filter((p) => p.imageId || has(p.link));
        heading(id);
        if (!posts.length) ph(id, 'Screenshots of the pre- and post-activity posts, with links.');
        for (const p of posts) {
          const kind = POST_KINDS.find((k) => k.value === p.kind)!;
          out.push({ section: id, t: 'subheading', text: kind.heading, size: 'sm' });
          if (p.imageId) out.push({ section: id, t: 'figure', imageId: p.imageId, label: p.label.trim() || kind.defaultLabel, link: p.link.trim() });
          else out.push({ section: id, t: 'para', runs: [{ text: p.label.trim() || kind.defaultLabel, link: p.link.trim() }], align: 'center' });
        }
        break;
      }
      case 'attendance': {
        heading(id);
        if (r.attendance.list.length) {
          const pages = r.attendance.list.reduce((n, a) => n + (a.type === 'pdf' ? a.pages || 1 : 1), 0);
          out.push({
            section: id,
            t: 'para',
            runs: [{ text: `The scanned copy of the signed attendance sheet is attached as an annexure (${pages} ${pages === 1 ? 'page' : 'pages'}).` }],
            align,
          });
          out.push({ section: id, t: 'attachments', items: r.attendance.list });
        } else ph(id, 'Upload the scanned, signed attendance sheet (PDF or photos). It is added as an annexure.');
        break;
      }
    }

    // export mode: drop a heading that ended up with nothing under it (optional sections only)
    if (!preview && out.length === before + 1 && out[before].t === 'heading' && id !== 'session') out.pop();

    for (const x of r.extras.filter((e) => e.after === id)) {
      const sec = `extra:${x.id}` as const;
      const start = out.length;
      if (has(x.title)) out.push({ section: sec, t: 'heading', text: x.title.trim() });
      if (x.kind === 'text' && has(x.text)) out.push({ section: sec, t: 'para', runs: parseInline(x.text.trim()), align });
      if (x.kind === 'points') {
        const items = listItems(x.points);
        if (items.length) out.push({ section: sec, t: 'list', items });
      }
      if (x.kind === 'table') {
        const b = tableBlock(sec, x.table);
        if (b) out.push(b);
      }
      if (!preview && out.length === start + 1) out.pop();
      if (preview && out.length === start) out.push({ section: sec, t: 'placeholder', text: 'Additional section – add a title and content.' });
    }
  }
  return out;
}

/** Image ids referenced by a block list (for preloading). */
export function imageIds(blocks: Block[]): string[] {
  const ids: string[] = [];
  for (const b of blocks) {
    if (b.t === 'photos') ids.push(...b.items.map((i) => i.imageId));
    if (b.t === 'figure') ids.push(b.imageId);
  }
  return ids;
}
