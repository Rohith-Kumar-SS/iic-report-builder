import { CAMPUS_SUFFIX, QUARTERS } from './options';
import type { Feedback, Quarter, Report, Session, Speaker, TeamMember } from './types';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEPT', 'OCT', 'NOV', 'DEC'];

/** "2026-04-22" -> "22 - APR - 2026" (the template's date style) */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  const [, y, mo, d] = m;
  return `${d} - ${MONTHS[Number(mo) - 1]} - ${y}`;
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export function formatDates(s: Pick<Session, 'dateMode' | 'dates'>): string {
  const dates = s.dates.filter(Boolean).sort();
  if (!dates.length) return '';
  if (s.dateMode === 'single') return formatDate(dates[0]);
  if (s.dateMode === 'range') {
    if (dates.length === 1) return formatDate(dates[0]);
    return `${formatDate(dates[0])} to ${formatDate(dates[dates.length - 1])}`;
  }
  return joinAnd(dates.map(formatDate));
}

/** "13:30" -> "1:30 PM" */
export function formatTime(t: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  if (!m) return '';
  let h = Number(m[1]);
  const min = m[2];
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${min} ${ap}`;
}

function minutesOf(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function spanLabel(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const parts: string[] = [];
  if (h) parts.push(plural(h, 'Hour', 'Hours'));
  if (mins) parts.push(plural(mins, 'Min', 'Mins'));
  return parts.join(' ') || '0 Mins';
}

/** Duration line, e.g. "3 Hours (9:00 AM – 12:00 PM)" or "2 Days" */
export function formatDuration(s: Session): string {
  const times = s.startTime && s.endTime ? `${formatTime(s.startTime)} – ${formatTime(s.endTime)}` : '';
  switch (s.durationMode) {
    case 'time': {
      const a = minutesOf(s.startTime);
      const b = minutesOf(s.endTime);
      if (a == null || b == null) return '';
      let diff = b - a;
      if (diff <= 0) diff += 24 * 60; // overnight, e.g. a 24-hour hackathon
      return `${spanLabel(diff)} (${times})`;
    }
    case 'days': {
      const n = Number(s.days);
      if (!n) return '';
      return times ? `${plural(n, 'Day', 'Days')} (${times})` : plural(n, 'Day', 'Days');
    }
    case 'hours': {
      const n = Number(s.hours);
      if (!n) return '';
      return plural(n, 'Hour', 'Hours');
    }
    default:
      return s.durationText.trim();
  }
}

export function formatVenue(s: Session): string {
  const venue = s.venue.trim();
  const full = venue && s.addCampus && !/amrita/i.test(venue) ? `${venue}, ${CAMPUS_SUFFIX}` : venue;
  if (s.mode === 'Online') return s.platform.trim();
  if (s.mode === 'Hybrid') return [full, s.platform.trim()].filter(Boolean).join(' / ');
  return full;
}

export function venueLabel(s: Session): string {
  if (s.mode === 'Online') return 'Platform';
  if (s.mode === 'Hybrid') return 'Venue / Platform';
  return 'Venue';
}

export function suggestQuarter(iso: string): Quarter | '' {
  const m = /^\d{4}-(\d{2})/.exec(iso || '');
  if (!m) return '';
  const month = Number(m[1]);
  return QUARTERS.find((q) => q.months.includes(month))?.value ?? '';
}

// ---------- names ----------

const SMALL_KEEP = new Set(['of', 'and', 'the', 'for', 'in', 'at', 'de', 'da', 'van', 'von']);

/** "rohith kumar s.s" -> "Rohith Kumar S.S"; leaves mixed-case input alone. */
export function titleCaseName(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim();
  if (!s) return s;
  const allLower = s === s.toLowerCase();
  const allUpper = s === s.toUpperCase() && /[A-Z]/.test(s);
  if (!allLower && !allUpper) return s;
  return s
    .split(' ')
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (i > 0 && SMALL_KEEP.has(lw)) return lw;
      // initials like "s.s" or "k.c.s"
      // and dot-less initials like "s" or "ss" (two letters with no vowel, so "Om" stays "Om")
      if (/^([a-z]\.)+[a-z]?\.?$/i.test(w) || w.length === 1 || (w.length === 2 && !/[aeiouy]/i.test(w)))
        return w.toUpperCase();
      return lw.replace(/(^|[-'])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
    })
    .join(' ');
}

/** Split a typed name that already starts with a salutation. */
export function splitSalutation(raw: string): { salutation: string; name: string } {
  const m = /^\s*(dr|mr|ms|mrs|prof)\.?\s+(.*)$/i.exec(raw);
  if (!m) return { salutation: '', name: raw };
  const key = m[1].toLowerCase();
  const map: Record<string, string> = { dr: 'Dr.', mr: 'Mr.', ms: 'Ms.', mrs: 'Mrs.', prof: 'Prof.' };
  return { salutation: map[key], name: m[2] };
}

export function fullName(p: { salutation: string; name: string }): string {
  const name = p.name.trim();
  if (!name) return '';
  return p.salutation ? `${p.salutation} ${name}` : name;
}

export function speakerName(s: Speaker): string {
  return fullName(s);
}

export function memberLine(m: TeamMember): string {
  const n = fullName(m);
  const d = m.detail.trim();
  return n && d ? `${n}, ${d}` : n || d;
}

export function feedbackHead(f: Feedback): string {
  return [f.name.trim(), [f.year, f.programme.trim()].filter(Boolean).join(' ')].filter(Boolean).join(' – ');
}

// ---------- text ----------

export function wordCount(text: string): number {
  const t = text.replace(/\*\*/g, '').trim();
  return t ? t.split(/\s+/).length : 0;
}

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  sup?: boolean;
  link?: string;
}

/** Inline formatting: **bold**. Ordinals like 3rd are superscripted when sup = true. */
export function parseInline(text: string, opts: { ordinals?: boolean } = {}): Run[] {
  const runs: Run[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    const bold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    const body = bold ? part.slice(2, -2) : part;
    if (opts.ordinals) {
      const pieces = body.split(/(\b\d+(?:st|nd|rd|th)\b)/g);
      for (const p of pieces) {
        if (!p) continue;
        const m = /^(\d+)(st|nd|rd|th)$/.exec(p);
        if (m) {
          runs.push({ text: m[1], bold });
          runs.push({ text: m[2], bold, sup: true });
        } else runs.push({ text: p, bold });
      }
    } else runs.push({ text: body, bold });
  }
  return runs;
}

export const plainText = (text: string) => text.replace(/\*\*([^*]+)\*\*/g, '$1');

// ---------- file names ----------

export function safeFileName(name: string): string {
  return name
    .replace(/[\\/]/g, '-')
    .replace(/[:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);
}

export function autoFileName(r: Pick<Report, 'quarter' | 'title'>): string {
  const title = plainText(r.title).trim() || 'IIC Activity Report';
  return safeFileName(`${r.quarter ? r.quarter + ' ' : ''}${title}_Final`);
}

export function reportFileName(r: Report): string {
  return r.fileName.trim() ? safeFileName(r.fileName) : autoFileName(r);
}

export function isUrl(s: string): boolean {
  return /^https?:\/\/\S+\.\S+/i.test(s.trim());
}
