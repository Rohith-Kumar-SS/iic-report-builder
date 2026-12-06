import { describe, expect, it } from 'vitest';
import { blankReport } from '../src/model/factory';
import {
  autoFileName, feedbackHead, formatDate, formatDates, formatDuration, formatTime, formatVenue, parseInline,
  safeFileName, splitSalutation, suggestQuarter, titleCaseName,
} from '../src/model/format';

const session = (p: Partial<ReturnType<typeof blankReport>['session']>) => ({ ...blankReport().session, ...p });

describe('dates in the template style', () => {
  it('formats one date', () => {
    expect(formatDate('2026-04-22')).toBe('22 - APR - 2026');
    expect(formatDate('2026-09-05')).toBe('05 - SEPT - 2026');
    expect(formatDate('')).toBe('');
  });
  it('joins several dates with "and" and a range with "to"', () => {
    expect(formatDates({ dateMode: 'multiple', dates: ['2026-03-12', '2026-03-10', '2026-03-11'] })).toBe(
      '10 - MAR - 2026, 11 - MAR - 2026 and 12 - MAR - 2026',
    );
    expect(formatDates({ dateMode: 'range', dates: ['2026-02-20', '2026-02-21'] })).toBe('20 - FEB - 2026 to 21 - FEB - 2026');
  });
});

describe('duration', () => {
  it('works out hours from the times', () => {
    expect(formatTime('13:30')).toBe('1:30 PM');
    expect(formatTime('00:05')).toBe('12:05 AM');
    expect(formatDuration(session({ durationMode: 'time', startTime: '09:00', endTime: '12:00' }))).toBe('3 Hours (9:00 AM – 12:00 PM)');
    expect(formatDuration(session({ durationMode: 'time', startTime: '10:00', endTime: '11:30' }))).toBe('1 Hour 30 Mins (10:00 AM – 11:30 AM)');
  });
  it('handles an overnight hackathon', () => {
    expect(formatDuration(session({ durationMode: 'time', startTime: '09:00', endTime: '09:00' }))).toBe('24 Hours (9:00 AM – 9:00 AM)');
  });
  it('supports days, hours and free text', () => {
    expect(formatDuration(session({ durationMode: 'days', days: '2', startTime: '', endTime: '' }))).toBe('2 Days');
    expect(formatDuration(session({ durationMode: 'hours', hours: '1' }))).toBe('1 Hour');
    expect(formatDuration(session({ durationMode: 'custom', durationText: ' Half day ' }))).toBe('Half day');
  });
});

describe('venue', () => {
  it('adds the campus once', () => {
    expect(formatVenue(session({ mode: 'Offline', venue: 'Amriteswari Hall', addCampus: true }))).toBe(
      'Amriteswari Hall, Amrita Vishwa Vidyapeetham, Coimbatore',
    );
    expect(formatVenue(session({ mode: 'Offline', venue: 'Amrita Vishwa Vidyapeetham, Coimbatore', addCampus: true }))).toBe(
      'Amrita Vishwa Vidyapeetham, Coimbatore',
    );
    expect(formatVenue(session({ mode: 'Online', venue: 'Hall', platform: 'Microsoft Teams' }))).toBe('Microsoft Teams');
  });
});

describe('quarter', () => {
  it('follows the IIC calendar (Q1 = Sep–Nov)', () => {
    expect(suggestQuarter('2026-09-14')).toBe('Q1');
    expect(suggestQuarter('2026-01-10')).toBe('Q2');
    expect(suggestQuarter('2026-04-22')).toBe('Q3');
    expect(suggestQuarter('2026-08-13')).toBe('Q4');
  });
});

describe('names', () => {
  it('title-cases names typed in one case only', () => {
    expect(titleCaseName('rohith kumar s.s')).toBe('Rohith Kumar S.S');
    expect(titleCaseName('PRIYA SS')).toBe('Priya SS');
    expect(titleCaseName('om prakash')).toBe('Om Prakash');
    expect(titleCaseName('McDonald Ravi')).toBe('McDonald Ravi');
  });
  it('splits a salutation typed into the name', () => {
    expect(splitSalutation('dr meera k')).toEqual({ salutation: 'Dr.', name: 'meera k' });
    expect(splitSalutation('Meera K')).toEqual({ salutation: '', name: 'Meera K' });
  });
  it('builds the feedback heading', () => {
    expect(feedbackHead({ id: 'x', name: 'Karthik S', year: '3rd Year', programme: 'B.Tech ECE', text: '' })).toBe(
      'Karthik S – 3rd Year B.Tech ECE',
    );
  });
});

describe('inline formatting', () => {
  it('reads **bold** and superscript ordinals', () => {
    expect(parseInline('Total – **350+**')).toEqual([{ text: 'Total – ', bold: false }, { text: '350+', bold: true }]);
    expect(parseInline('3rd Year', { ordinals: true })).toEqual([
      { text: '3', bold: false },
      { text: 'rd', bold: false, sup: true },
      { text: ' Year', bold: false },
    ]);
  });
});

describe('file names', () => {
  it('starts with the quarter and ends with _Final', () => {
    expect(autoFileName({ quarter: 'Q4', title: 'Session on “Lean Start-up & MVP”' })).toBe('Q4 Session on “Lean Start-up & MVP”_Final');
    expect(safeFileName('Talk: AI/ML? <2026>')).toBe('Talk AI-ML 2026');
    expect(autoFileName({ quarter: '', title: '' })).toBe('IIC Activity Report_Final');
  });
});
