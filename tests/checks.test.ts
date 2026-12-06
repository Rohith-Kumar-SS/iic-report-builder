import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { completenessIssues, completionScore } from '../src/checks/completeness';
import { styleIssues } from '../src/checks/rules';
import { blankReport, newPoint, sampleReport } from '../src/model/factory';
import { DEFAULT_SETTINGS, type Report } from '../src/model/types';

const withObjective = (text: string) => produce(sampleReport(), (d) => { d.objective = text; });
const issuesIn = (r: Report, settings = DEFAULT_SETTINGS) => styleIssues(r, settings).filter((i) => i.section === 'objective');
const fixAll = (r: Report, rule: string) => {
  let out = r;
  for (const i of styleIssues(out, DEFAULT_SETTINGS).filter((x) => x.rule === rule && x.section === 'objective'))
    out = produce(out, (d) => i.apply?.(d, i.replacements?.[0] ?? ''));
  return out;
};

describe('writing checks', () => {
  it('finds and fixes double spaces', () => {
    const r = withObjective('To build  skills in design thinking.');
    expect(issuesIn(r).some((i) => i.rule === 'double-space')).toBe(true);
    expect(fixAll(r, 'double-space').objective).toBe('To build skills in design thinking.');
  });

  it('finds repeated words', () => {
    const r = withObjective('To explain the the basics of patents.');
    expect(issuesIn(r).some((i) => i.rule === 'repeated-word')).toBe(true);
  });

  it('flags US spelling in a British report and leaves real words alone', () => {
    const us = issuesIn(withObjective('To organize a workshop on analysis and emphasis of ideas.'));
    const variants = us.filter((i) => i.rule === 'spelling-variant');
    expect(variants.map((i) => i.context?.bad.toLowerCase())).toEqual(['organize']);
    expect(variants[0].replacements?.[0]).toBe('organise');
    const gb = issuesIn(withObjective('To organise a workshop.'), { ...DEFAULT_SETTINGS, spelling: 'en-US' });
    expect(gb.some((i) => i.rule === 'spelling-variant')).toBe(true);
  });

  it('catches this/these agreement slips', () => {
    const r = withObjective('This workshop were organised for students. These sessions was useful. The class were full.');
    expect(fixAll(r, 'agreement').objective).toBe('This workshop was organised for students. These sessions were useful. The class were full.');
  });

  it('corrects the campus name', () => {
    const r = withObjective('Held at Amrita Vishwa Vidyapeetam, coimbatore.');
    const names = issuesIn(r).filter((i) => i.rule === 'house-spelling');
    expect(names.length).toBeGreaterThanOrEqual(2);
    expect(fixAll(r, 'house-spelling').objective).toBe('Held at Amrita Vishwa Vidyapeetham, Coimbatore.');
  });

  it('has no writing problems in the bundled example', () => {
    const problems = styleIssues(sampleReport(), DEFAULT_SETTINGS).filter((i) => i.severity !== 'tip');
    expect(problems.map((i) => `${i.rule}: ${i.context?.bad ?? i.message}`)).toEqual([]);
  });
});

describe('completeness', () => {
  it('lists the required fields of a blank report', () => {
    const labels = completenessIssues(blankReport()).filter((i) => i.severity === 'error').map((i) => i.label);
    for (const l of ['Title', 'Date', 'Objective']) expect(labels).toContain(l);
  });

  it('notices a quarter that does not match the date', () => {
    const r = produce(sampleReport(), (d) => { d.quarter = 'Q2'; });
    expect(completenessIssues(r).some((i) => i.label === 'Quarter' && /Q4/.test(i.message))).toBe(true);
  });

  it('warns about leftover <placeholders>', () => {
    const r = produce(sampleReport(), (d) => { d.highlights.push(newPoint('Number of teams – <number>')); });
    expect(completenessIssues(r).some((i) => /placeholder|<number>/i.test(i.message))).toBe(true);
  });

  it('scores the example higher than a blank report', () => {
    expect(completionScore(sampleReport())).toBeGreaterThan(completionScore(blankReport()));
  });
});
