// Grammar and spelling via the free LanguageTool service (api.languagetool.org).
// Only the report text is sent, and only when the person presses "Check grammar".
import type { Report, Settings } from '../model/types';
import { namesInReport, textFields, type TextField } from './fields';
import { spliceFix, type Issue } from './rules';

const ENDPOINT = 'https://api.languagetool.org/v2/check';
const MAX_CHARS = 14000;

// Words used across IIC reports that a general dictionary does not know.
const HOUSE_WORDS = [
  'amrita', 'vishwa', 'vidyapeetham', 'amriteswari', 'anugraha', 'sandeepani', 'acharya', 'viveka', 'coimbatore', 'ettimadai',
  'iic', 'aicte', 'moe', 'mic', 'yukti', 'aicace', 'aic', 'ace', 'ideathon', 'hackathon', 'hackathons', 'nitrostack', 'mcp',
  'okrs', 'okr', 'mvp', 'mvps', 'ipr', 'espacenet', 'startups', 'start-ups', 'sih', 'avishkar', 'fintech', 'healthtech',
  'bfsi', 'agentic', 'convener', 'b.tech', 'msc', 'int', 'cse', 'ece', 'eee', 'mee', 'aids', 'aie', 'ccio', 'vapt',
];

interface LtMatch {
  message: string;
  shortMessage?: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule: { id: string; issueType?: string; category: { id: string; name: string } };
}

interface Segment {
  field: TextField;
  text: string;
  start: number;
}

function chunks(fields: TextField[], r: Report): Segment[][] {
  const groups: Segment[][] = [];
  let cur: Segment[] = [];
  let len = 0;
  for (const f of fields) {
    const text = f.get(r);
    if (!text.trim() || f.kind === 'link' || f.kind === 'name') continue;
    if (len + text.length + 2 > MAX_CHARS && cur.length) {
      groups.push(cur);
      cur = [];
      len = 0;
    }
    cur.push({ field: f, text, start: len });
    len += text.length + 2; // "\n\n" separator
  }
  if (cur.length) groups.push(cur);
  return groups;
}

export class GrammarError extends Error {}

export async function checkGrammar(r: Report, settings: Settings, signal?: AbortSignal): Promise<Issue[]> {
  const ignore = new Set([...HOUSE_WORDS, ...namesInReport(r), ...settings.dictionary.map((w) => w.toLowerCase())]);
  const out: Issue[] = [];
  let n = 0;
  const all = chunks(textFields(r), r);
  for (const [gi, group] of all.entries()) {
    const body = new URLSearchParams({
      text: group.map((g) => g.text).join('\n\n'),
      language: settings.spelling,
      disabledRules: 'WHITESPACE_RULE,EN_QUOTES,DASH_RULE',
      // British reports here use -ise (organise); LanguageTool's Oxford-spelling style rule would push -ize
      disabledCategories: 'BRE_STYLE_OXFORD_SPELLING',
    });
    let res: Response;
    try {
      res = await fetch(ENDPOINT, { method: 'POST', body, signal, headers: { Accept: 'application/json' } });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      throw new GrammarError('Could not reach LanguageTool. Check the internet connection and try again.');
    }
    if (res.status === 429) throw new GrammarError('LanguageTool is limiting requests. Wait a minute and check again.');
    if (!res.ok) throw new GrammarError(`LanguageTool answered with an error (${res.status}). Try again in a moment.`);
    const data = (await res.json()) as { matches: LtMatch[] };
    for (const m of data.matches) {
      const seg = group.find((g) => m.offset >= g.start && m.offset + m.length <= g.start + g.text.length);
      if (!seg) continue;
      const start = m.offset - seg.start;
      const end = start + m.length;
      const bad = seg.text.slice(start, end);
      const isSpelling = m.rule.issueType === 'misspelling' || m.rule.category.id === 'TYPOS';
      if (isSpelling && bad.split(/[\s-]+/).every((w) => ignore.has(w.toLowerCase().replace(/[^a-z.\-']/g, '')))) continue;
      if (isSpelling && /^[A-Z0-9][A-Z0-9-]+$/.test(bad)) continue; // acronyms and IDs
      if (/\*\*/.test(bad)) continue;
      out.push({
        id: `lt-${++n}`,
        rule: m.rule.id,
        source: 'grammar',
        severity: isSpelling ? 'warn' : m.rule.issueType === 'style' ? 'tip' : 'warn',
        section: seg.field.section,
        label: seg.field.label,
        message: m.message,
        context: {
          before: (start > 28 ? '…' : '') + seg.text.slice(Math.max(0, start - 28), start),
          bad,
          after: seg.text.slice(end, end + 28) + (end + 28 < seg.text.length ? '…' : ''),
        },
        replacements: m.replacements.slice(0, 4).map((x) => x.value),
        fieldKey: seg.field.key,
        apply: spliceFix(seg.field, start, end, bad),
      });
    }
    // the free service allows about 20 requests a minute; pause between chunks of a long report
    if (gi < all.length - 1) await new Promise((res) => setTimeout(res, 3200));
  }
  return out;
}
