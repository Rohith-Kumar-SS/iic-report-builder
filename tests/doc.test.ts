import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { buildDoc, type Block } from '../src/model/doc';
import { blankReport, newSpeaker, reportFromPreset, sampleReport } from '../src/model/factory';

const headings = (blocks: Block[]) => blocks.filter((b) => b.t === 'heading').map((b) => (b as { text: string }).text);

describe('document layout', () => {
  it('starts with the logos and the title', () => {
    const blocks = buildDoc(sampleReport(), { mode: 'export', justify: true });
    expect(blocks[0].t).toBe('logos');
    expect(blocks[1]).toMatchObject({ t: 'title', text: 'Session on “Lean Start-up & Minimum Viable Product/Business”' });
  });

  it('keeps the template order of sections', () => {
    const h = headings(buildDoc(sampleReport(), { mode: 'export', justify: true }));
    const order = ['Session Details', 'Objective', 'Speaker Details', 'Key Highlights', 'Activity Outcome'];
    const idx = order.map((name) => h.findIndex((x) => x.toLowerCase().startsWith(name.toLowerCase())));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });

  it('writes session details as label/value rows', () => {
    const kv = buildDoc(sampleReport(), { mode: 'export', justify: true }).find((b) => b.t === 'kv' && b.section === 'session');
    const rows = (kv as Extract<Block, { t: 'kv' }>).rows.map((r) => [r.label, r.value.map((x) => x.text).join('')]);
    expect(rows).toContainEqual(['Date', '13 - AUG - 2026']);
    expect(rows).toContainEqual(['Duration', '4 Hours']);
    expect(rows).toContainEqual(['Level', 'Level 1']);
    expect(rows).toContainEqual(['Venue', 'Amriteswari Hall, Amrita Vishwa Vidyapeetham, Coimbatore']);
  });

  it('uses rows for one speaker and a table for several', () => {
    const one = buildDoc(sampleReport(), { mode: 'export', justify: true }).filter((b) => b.section === 'speakers');
    expect(one.some((b) => b.t === 'kv')).toBe(true);
    const two = produce(sampleReport(), (d) => { d.speakers.list.push(newSpeaker({ salutation: 'Dr.', name: 'Second Speaker' })); });
    const blocks = buildDoc(two, { mode: 'export', justify: true }).filter((b) => b.section === 'speakers');
    expect(blocks.some((b) => b.t === 'table')).toBe(true);
  });

  it('shows hints only in the preview, never in the exported file', () => {
    const blank = blankReport();
    expect(buildDoc(blank, { mode: 'preview', justify: true }).some((b) => b.t === 'placeholder')).toBe(true);
    expect(buildDoc(blank, { mode: 'export', justify: true }).some((b) => b.t === 'placeholder')).toBe(false);
  });

  it('leaves out a switched-off speaker section', () => {
    const r = produce(sampleReport(), (d) => { d.speakers.include = false; });
    expect(buildDoc(r, { mode: 'export', justify: true }).some((b) => b.section === 'speakers')).toBe(false);
  });

  it('builds every preset without errors', () => {
    for (const p of ['talk', 'workshop', 'hackathon', 'expo', 'ipr', 'blank'] as const) {
      expect(buildDoc(reportFromPreset(p), { mode: 'preview', justify: true }).length).toBeGreaterThan(3);
    }
  });
});
