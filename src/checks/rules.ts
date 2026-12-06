// Offline writing checks. Each finding can carry a one-click fix.
import type { Draft } from 'immer';
import { titleCaseName, splitSalutation, wordCount, isUrl } from '../model/format';
import type { Report, SectionId, Settings } from '../model/types';
import { textFields, type TextField } from './fields';

export type Severity = 'error' | 'warn' | 'tip';

export interface Issue {
  id: string;
  rule: string;
  source: 'complete' | 'style' | 'grammar';
  severity: Severity;
  section: SectionId | 'extra';
  label: string;
  message: string;
  /** the text around the problem, with the problem in [brackets] for display */
  context?: { before: string; bad: string; after: string };
  replacements?: string[];
  fieldKey?: string;
  apply?: (d: Draft<Report>, replacement: string) => void;
}

function contextOf(text: string, start: number, end: number) {
  return {
    before: (start > 28 ? '…' : '') + text.slice(Math.max(0, start - 28), start),
    bad: text.slice(start, end),
    after: text.slice(end, end + 28) + (end + 28 < text.length ? '…' : ''),
  };
}

export function spliceFix(f: TextField, start: number, end: number, expected: string) {
  return (d: Draft<Report>, replacement: string) => {
    const cur = f.get(d);
    let at = start;
    if (cur.slice(start, end) !== expected) {
      // the text moved since the check ran (an earlier fix in the same field): use the nearest copy
      if (!expected) return;
      let best = -1;
      for (let i = cur.indexOf(expected); i >= 0; i = cur.indexOf(expected, i + 1))
        if (best < 0 || Math.abs(i - start) < Math.abs(best - start)) best = i;
      if (best < 0) return;
      at = best;
    }
    f.set(d, cur.slice(0, at) + replacement + cur.slice(at + expected.length));
  };
}

interface Pattern {
  rule: string;
  re: RegExp;
  severity: Severity;
  kinds: TextField['kind'][];
  message: string | ((m: RegExpExecArray) => string);
  fix: (m: RegExpExecArray) => string | null;
  /** offset of the replaced part inside the match (default: whole match) */
  group?: number;
}

const PROSE: TextField['kind'][] = ['prose', 'point', 'title', 'short'];

// Institution names that are often misspelt in reports.
const NAME_FIXES: [RegExp, string][] = [
  [/\bVi(?:s|sh)wa\s+Vid(?:h)?yap(?:ee|i)(?:t)?h?am\b/gi, 'Vishwa Vidyapeetham'],
  [/\bAmrit(?:e|h)s(?:h)?wari\b/gi, 'Amriteswari'],
  [/\bCoimbat(?:ore|or|ur|oor)\b/gi, 'Coimbatore'],
  [/\bInstitut(?:ion|ions|e)\s+Innovation\s+Council\b/gi, 'Institution’s Innovation Council'],
  [/\bInstitution'?s\s+innovation\s+council\b/g, 'Institution’s Innovation Council'],
  [/\bAicte\b/g, 'AICTE'],
  [/\bIic\b/g, 'IIC'],
  [/\bIpr\b/g, 'IPR'],
  [/\bMvp\b/g, 'MVP'],
  [/\bAi\b(?=[\s-])/g, 'AI'],
  [/\bQ\s?(?:&|and)\s?A\b/g, 'Q&A'],
];

const IZE = '(?:e|ed|es|ing|ation|ations|er|ers)';
const OUR = '(?:s|ed|ing|al|able|ful)?';
const GB_US: [string, string, string][] = [
  ['organis', 'organiz', IZE], ['recognis', 'recogniz', IZE], ['emphasis', 'emphasiz', '(?:e|ed|es|ing)'], ['utilis', 'utiliz', IZE],
  ['realis', 'realiz', IZE], ['prioritis', 'prioritiz', IZE], ['specialis', 'specializ', '(?:e|ed|es|ing|ation)'], ['minimis', 'minimiz', IZE],
  ['maximis', 'maximiz', IZE], ['optimis', 'optimiz', IZE], ['familiaris', 'familiariz', IZE], ['categoris', 'categoriz', IZE],
  ['finalis', 'finaliz', '(?:e|ed|es|ing|ation)'], ['visualis', 'visualiz', IZE], ['summaris', 'summariz', IZE],
  ['behaviour', 'behavior', OUR], ['colour', 'color', OUR], ['favour', 'favor', OUR], ['honour', 'honor', OUR], ['endeavour', 'endeavor', OUR],
];

const PATTERNS: Pattern[] = [
  { rule: 'double-space', re: /(?<=\S)( {2,})(?=\S)/g, severity: 'warn', kinds: PROSE, message: 'Extra space between words.', fix: () => ' ' },
  { rule: 'space-before-punct', re: /(?<=\w) +(?=[,.;:!?](?:\s|$))/g, severity: 'warn', kinds: PROSE, message: 'Remove the space before the punctuation mark.', fix: () => '' },
  {
    rule: 'space-after-punct', re: /(?<=[a-z]{2})([,;])(?=[A-Za-z])/g, severity: 'warn', kinds: PROSE,
    message: 'Add a space after the punctuation mark.', fix: (m) => `${m[1]} `,
  },
  {
    rule: 'space-after-stop', re: /(?<=[a-z]{3})\.(?=[A-Z][a-z]{2,})/g, severity: 'warn', kinds: PROSE,
    message: 'Add a space after the full stop.', fix: () => '. ',
  },
  {
    rule: 'salutation', re: /\b(Dr|Mr|Ms|Mrs|Prof)(?:\.(?=[A-Z])|\s+(?=[A-Z][a-z]))/g, severity: 'warn', kinds: PROSE,
    message: (m) => `Write “${m[1]}.” followed by a space.`, fix: (m) => `${m[1]}. `,
  },
  {
    rule: 'repeated-word', re: /\b([A-Za-z]+)\s+\1\b/gi, severity: 'warn', kinds: PROSE,
    message: (m) => `“${m[1]}” is repeated.`, fix: (m) => m[1],
  },
  {
    rule: 'agreement', re: /\b(?:This|this|That|that) [a-z]+(?<!s) (were)\b/g, severity: 'warn', kinds: ['prose', 'point'], group: 1,
    message: 'Use “was” after a singular subject (this/that …).', fix: () => 'was',
  },
  {
    rule: 'agreement', re: /\b(?:These|these|Those|those) [a-z]+s (was)\b/g, severity: 'warn', kinds: ['prose', 'point'], group: 1,
    message: 'Use “were” after a plural subject (these/those …).', fix: () => 'were',
  },
  { rule: 'lowercase-i', re:/(?<=^|\s)i(?=\s|['’])/g, severity: 'warn', kinds: PROSE, message: 'Capitalise “I”.', fix: () => 'I' },
  {
    rule: 'sentence-start', re: /(?:^|[.!?]\s+)([a-z])(?=[a-z]*\s)/g, severity: 'tip', kinds: ['prose', 'point'], group: 1,
    message: 'Start the sentence with a capital letter.', fix: (m) => m[1].toUpperCase(),
  },
  {
    rule: 'time-dash', re: /(?<=\d(?:\s?[AaPp][Mm])?)\s-\s(?=\d)/g, severity: 'tip', kinds: PROSE,
    message: 'Use an en dash (–) between times and numbers in a range.', fix: () => ' – ',
  },
  {
    rule: 'emoji', re: /\p{Extended_Pictographic}️?/gu, severity: 'warn', kinds: PROSE,
    message: 'Emoji do not print in the PDF. Remove it.', fix: () => '',
  },
];

let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;

function patternIssues(f: TextField, text: string, out: Issue[]) {
  for (const p of PATTERNS) {
    if (!p.kinds.includes(f.kind)) continue;
    p.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = p.re.exec(text))) {
      if (m[0].length === 0) { p.re.lastIndex++; continue; }
      let start = m.index;
      let end = m.index + m[0].length;
      if (p.group) {
        const inner = m[0].lastIndexOf(m[p.group]);
        start = m.index + inner;
        end = start + m[p.group].length;
      }
      // skip things inside links or email addresses
      const word = text.slice(Math.max(0, start - 30), end + 30);
      if (/https?:\/\/|www\.|@/.test(word) && p.rule.startsWith('space')) continue;
      const fix = p.fix(m);
      const bad = text.slice(start, end);
      out.push({
        id: nextId(p.rule),
        rule: p.rule,
        source: 'style',
        severity: p.severity,
        section: f.section,
        label: f.label,
        message: typeof p.message === 'string' ? p.message : p.message(m),
        context: contextOf(text, start, end),
        replacements: fix == null ? [] : [fix],
        fieldKey: f.key,
        apply: spliceFix(f, start, end, bad),
      });
    }
  }
  for (const [re, good] of NAME_FIXES) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m[0] === good) continue;
      out.push({
        id: nextId('name'),
        rule: 'house-spelling',
        source: 'style',
        severity: 'warn',
        section: f.section,
        label: f.label,
        message: `Write “${good}”.`,
        context: contextOf(text, m.index, m.index + m[0].length),
        replacements: [good],
        fieldKey: f.key,
        apply: spliceFix(f, m.index, m.index + m[0].length, m[0]),
      });
    }
  }
}

function spellingVariantIssues(f: TextField, text: string, variant: Settings['spelling'], out: Issue[]) {
  for (const [gb, us, suffix] of GB_US) {
    const wrong = variant === 'en-GB' ? us : gb;
    const right = variant === 'en-GB' ? gb : us;
    const re = new RegExp(String.raw`\b([A-Za-z]*?)(` + wrong + ')(' + suffix + String.raw`)\b`, 'gi');
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const word = m[0];
      const stem = m[2];
      const fixedStem = /^[A-Z]/.test(stem) ? right[0].toUpperCase() + right.slice(1) : right;
      const fixed = m[1] + fixedStem + m[3];
      out.push({
        id: nextId('variant'),
        rule: 'spelling-variant',
        source: 'style',
        severity: 'tip',
        section: f.section,
        label: f.label,
        message: `${variant === 'en-GB' ? 'British' : 'American'} spelling is set for this report: “${fixed}”.`,
        context: contextOf(text, m.index, m.index + word.length),
        replacements: [fixed],
        fieldKey: f.key,
        apply: spliceFix(f, m.index, m.index + word.length, word),
      });
    }
  }
}

function nameIssues(f: TextField, text: string, out: Issue[]) {
  const t = text.trim();
  if (!t) return;
  const sal = splitSalutation(t);
  if (sal.salutation && (f.key.startsWith('spk-name') || f.key.startsWith('team-name'))) {
    const id = f.key.split(':')[1];
    out.push({
      id: nextId('sal'),
      rule: 'name-salutation',
      source: 'style',
      severity: 'warn',
      section: f.section,
      label: f.label,
      message: `Move “${sal.salutation}” to the salutation box so it is formatted the same way everywhere.`,
      context: { before: '', bad: t, after: '' },
      replacements: [titleCaseName(sal.name)],
      fieldKey: f.key,
      apply: (d, v) => {
        const list = f.key.startsWith('spk') ? d.speakers.list : d.team;
        const x = list.find((y) => y.id === id);
        if (x) { x.salutation = sal.salutation; x.name = v; }
      },
    });
    return;
  }
  const fixed = titleCaseName(t);
  if (fixed !== t)
    out.push({
      id: nextId('case'),
      rule: 'name-case',
      source: 'style',
      severity: 'warn',
      section: f.section,
      label: f.label,
      message: 'Write names with a capital first letter for each part.',
      context: { before: '', bad: t, after: '' },
      replacements: [fixed],
      fieldKey: f.key,
      apply: (d, v) => f.set(d, v),
    });
}

function listEndingIssues(fields: TextField[], r: Report, out: Issue[]) {
  const lists = new Map<string, TextField[]>();
  for (const f of fields) if (f.list) lists.set(f.list, [...(lists.get(f.list) ?? []), f]);
  for (const [, fs] of lists) {
    const filled = fs.filter((f) => f.get(r).trim());
    if (filled.length < 3) continue;
    const withStop = filled.filter((f) => /[.!?:,]\**$/.test(f.get(r).trim()));
    // the KPI lists end with values, leave them alone
    if (filled[0].list === 'kpi') continue;
    if (withStop.length >= filled.length / 2 && withStop.length < filled.length) {
      for (const f of filled) {
        const t = f.get(r).trimEnd();
        if (/[.!?:,]\**$/.test(t)) continue;
        out.push({
          id: nextId('stop'),
          rule: 'list-full-stop',
          source: 'style',
          severity: 'tip',
          section: f.section,
          label: f.label,
          message: 'Most points in this list end with a full stop. End this one the same way.',
          context: { before: t.slice(-40), bad: '', after: '' },
          replacements: ['.'],
          fieldKey: f.key,
          apply: (d) => { const cur = f.get(d).trimEnd(); if (!/[.!?:,]\**$/.test(cur)) f.set(d, cur + '.'); },
        });
      }
    }
  }
}

function linkIssues(f: TextField, text: string, out: Issue[]) {
  const t = text.trim();
  if (!t) return;
  if (!isUrl(t)) {
    const fixed = /^www\./i.test(t) ? `https://${t}` : null;
    out.push({
      id: nextId('link'),
      rule: 'link',
      source: 'style',
      severity: 'warn',
      section: f.section,
      label: f.label,
      message: fixed ? 'Links need to start with https://.' : 'This does not look like a web link. Paste the full address of the post.',
      context: { before: '', bad: t, after: '' },
      replacements: fixed ? [fixed] : [],
      fieldKey: f.key,
      apply: (d, v) => f.set(d, v),
    });
  }
}

function lengthIssues(r: Report, out: Issue[]) {
  const objWords = wordCount(r.objective);
  if (objWords > 120)
    out.push({ id: nextId('len'), rule: 'length', source: 'style', severity: 'tip', section: 'objective', label: 'Objective', message: `The objective has ${objWords} words. The template asks for 4–5 lines (about 60–110 words).` });
  const desc = wordCount([r.description.intro, ...r.description.points.map((p) => p.text)].join(' '));
  if (desc > 0 && (desc < 150 || desc > 200))
    out.push({ id: nextId('len'), rule: 'length', source: 'style', severity: 'tip', section: 'description', label: 'Activity description', message: `The description has ${desc} words. The template asks for 150–200 words.` });
  const hl = r.highlights.filter((p) => p.text.trim()).length;
  if (hl > 0 && (hl < 5 || hl > 8))
    out.push({ id: nextId('len'), rule: 'length', source: 'style', severity: 'tip', section: 'highlights', label: 'Key highlights', message: `There are ${hl} highlights. The template asks for 5–8 short points.` });
  const fb = r.feedback.list.filter((f) => f.text.trim()).length;
  if (fb > 3)
    out.push({ id: nextId('len'), rule: 'length', source: 'style', severity: 'tip', section: 'feedback', label: 'Feedback', message: `There are ${fb} feedback entries. The template asks for 2–3.` });
}

export function styleIssues(r: Report, settings: Settings): Issue[] {
  const out: Issue[] = [];
  const fields = textFields(r);
  for (const f of fields) {
    const text = f.get(r);
    if (!text) continue;
    if (f.kind === 'name') nameIssues(f, text, out);
    else if (f.kind === 'link') linkIssues(f, text, out);
    else {
      patternIssues(f, text, out);
      if (f.kind !== 'title' && f.kind !== 'short') spellingVariantIssues(f, text, settings.spelling, out);
    }
  }
  listEndingIssues(fields, r, out);
  lengthIssues(r, out);
  return out;
}
