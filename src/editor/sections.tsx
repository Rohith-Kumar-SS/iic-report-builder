import type { Draft } from 'immer';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown, ArrowUp, CalendarPlus, FileText, Image as ImageIcon, MapPin, Paperclip, Plus, Trash2, UserPlus, X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { newAttachment, newExtra, newFeedback, newMember, newPhoto, newPost, newSpeaker, newTable } from '../model/factory';
import {
  autoFileName, formatDate, formatDates, formatDuration, formatVenue, reportFileName, splitSalutation, suggestQuarter,
  titleCaseName, wordCount,
} from '../model/format';
import {
  ACTIVITY_CATEGORIES, CAMPUS_SUFFIX, KNOWN_TITLES, LED_BY, LEVELS, PHOTO_GUIDES, PLATFORMS, POST_KINDS, PROGRAMMES, QUARTERS,
  ROLES, SALUTATIONS, SECTIONS, SPEAKER_HEADINGS, TABLE_PRESETS, THEMES, VENUES, YEARS, sectionMeta,
} from '../model/options';
import type { Quarter, Report, SectionId, TablePresetId } from '../model/types';
import { deleteFile } from '../store/db';
import { savePdf, saveImage } from '../store/files';
import { Button, Field, IconButton, Segmented, TextArea, Toggle, cx } from '../ui/controls';
import { toast } from '../ui/overlay';
import { Combo, Select } from '../ui/Select';
import { GeoBadge, ImageDrop, useFileUrl } from './ImageDrop';
import { PointsEditor } from './PointsEditor';
import { TableEditor } from './TableEditor';
import { closePdf, openPdf, renderPage } from '../export/pdfPages';
import { getFile } from '../store/db';

export type Up = (recipe: (d: Draft<Report>) => void) => void;

export interface Memory {
  venues: string[];
  names: string[];
  details: string[];
  organisations: string[];
}

export interface SectionProps {
  r: Report;
  up: Up;
  memory: Memory;
}

// ---------- shared pieces ----------

function Shell({ id, r, up, children, toggle, extraHint }: { id: SectionId | 'extras'; r: Report; up: Up; children: ReactNode; toggle?: ReactNode; extraHint?: ReactNode }) {
  const meta = id === 'extras' ? null : sectionMeta(id);
  const heading = id === 'extras' ? 'Additional sections' : id === 'speakers' ? r.speakers.heading : meta!.heading;
  const index = id === 'extras' ? null : SECTIONS.findIndex((s) => s.id === id) + 1;
  return (
    <section aria-labelledby={`h-${id}`} className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-crimson uppercase">
          {index ? `Template section ${index} of ${SECTIONS.length}` : 'Beyond the template'}
        </p>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id={`h-${id}`} className="font-display text-[28px] leading-tight font-semibold tracking-tight text-ink sm:text-[32px]">
            {heading}
          </h2>
          {toggle}
        </div>
        <p className="max-w-[62ch] text-[15px] leading-relaxed text-ink-2">{meta?.hint ?? 'Tables or points the template does not cover, such as judges, jury panels or shortlisted teams. Place each one after any section.'}</p>
        {extraHint}
      </header>
      {children}
      {id !== 'extras' && id !== 'session' && (
        <div className="border-t border-dashed border-line pt-4">
          <Toggle
            checked={!!r.newPage[id]}
            onChange={(v) => up((d) => { d.newPage[id] = v; })}
            label="Start this section on a new page"
            description="Useful for photographs and screenshots, so they are not split across pages."
          />
        </div>
      )}
    </section>
  );
}

function Counter({ n, min, max, unit }: { n: number; min: number; max: number; unit: string }) {
  const ok = n >= min && n <= max;
  return (
    <span className={cx(n === 0 ? 'text-ink-3' : ok ? 'text-ok' : 'text-[#b26a00]')}>
      {n} {unit} · aim {min}–{max}
    </span>
  );
}

function Preview({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-lg bg-desk px-2.5 py-1 font-mono text-[12px] text-ink-2">
      <span className="text-ink-3">prints as</span> {children || '—'}
    </span>
  );
}

function nameBlur<T extends { salutation: string; name: string }>(x: T) {
  const split = splitSalutation(x.name);
  if (split.salutation && !x.salutation) {
    x.salutation = split.salutation;
    x.name = split.name;
  }
  x.name = titleCaseName(x.name);
}

function ListCard({ children, onRemove, onUp, onDown, title }: { children: ReactNode; onRemove?: () => void; onUp?: () => void; onDown?: () => void; title: string }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2 }}
      className="rounded-2xl border border-line bg-white p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-ink-3 uppercase">{title}</span>
        <div className="flex">
          {onUp && <IconButton label="Move up" onClick={onUp}><ArrowUp className="size-4" /></IconButton>}
          {onDown && <IconButton label="Move down" onClick={onDown}><ArrowDown className="size-4" /></IconButton>}
          {onRemove && <IconButton label={`Remove ${title.toLowerCase()}`} onClick={onRemove}><Trash2 className="size-4" /></IconButton>}
        </div>
      </div>
      {children}
    </motion.div>
  );
}

function moveItem<T>(arr: T[], i: number, dir: -1 | 1) {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
}

function AddButton({ onClick, children, icon }: { onClick: () => void; children: ReactNode; icon?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex w-fit items-center gap-2 rounded-xl border border-dashed border-line-2 px-3.5 py-2.5 text-[13px] font-semibold text-indigo transition-colors hover:border-indigo hover:bg-indigo-soft/50"
    >
      {icon ?? <Plus className="size-4" />} {children}
    </button>
  );
}

// ---------- 1. session ----------

export function SessionSection({ r, up, memory }: SectionProps) {
  const s = r.session;
  const [editName, setEditName] = useState(false);
  const firstDate = s.dates.filter(Boolean).sort()[0] ?? '';
  const q = suggestQuarter(firstDate);

  const setDate = (i: number, v: string) =>
    up((d) => {
      d.session.dates[i] = v;
      const sorted = d.session.dates.filter(Boolean).sort();
      const sq = suggestQuarter(sorted[0] ?? '');
      if (!d.quarter && sq) d.quarter = sq;
    });

  return (
    <Shell id="session" r={r} up={up}>
      <Field label="Title of the session" htmlFor="title" required hint="Use the activity name exactly as it appears on the IIC portal. Start typing to pick a common one.">
        <Combo id="title" value={r.title} onChange={(v) => up((d) => { d.title = v; })} suggestions={KNOWN_TITLES} placeholder="e.g. Workshop on Prototype/Process Design and Development" />
      </Field>

      <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
        <Field label="Quarter" htmlFor="quarter" hint={q && q !== r.quarter ? <button type="button" className="font-semibold text-indigo hover:underline" onClick={() => up((d) => { d.quarter = q; })}>Use {q} for this date</button> : 'IIC year: Q1 starts in September.'}>
          <Select id="quarter" label="Quarter" value={r.quarter} onChange={(v) => up((d) => { d.quarter = v as Quarter; })} options={QUARTERS.map((x) => ({ value: x.value, label: x.label }))} />
        </Field>
        <Field label="File name" htmlFor="fname" hint={editName ? 'Leave empty to go back to the automatic name.' : 'Built from the quarter and the title, like the reports already on file.'}>
          {editName ? (
            <input id="fname" className="field font-mono text-[13px]" value={r.fileName} placeholder={autoFileName(r)} onChange={(e) => up((d) => { d.fileName = e.target.value; })} onBlur={() => setEditName(false)} autoFocus />
          ) : (
            <button type="button" onClick={() => setEditName(true)} className="field flex items-center justify-between gap-2 text-left font-mono text-[13px]">
              <span className="truncate">{reportFileName(r)}<span className="text-ink-3">.pdf</span></span>
              <span className="shrink-0 font-sans text-xs font-semibold text-indigo">Edit</span>
            </button>
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] font-semibold">Date<span className="ml-0.5 text-crimson">*</span></span>
          <Segmented
            label="Date type"
            size="sm"
            value={s.dateMode}
            onChange={(v) => up((d) => {
              d.session.dateMode = v;
              if (v === 'single') d.session.dates = [d.session.dates[0] ?? ''];
              else if (d.session.dates.length < 2) d.session.dates.push('');
            })}
            options={[{ value: 'single', label: 'One day' }, { value: 'multiple', label: 'Separate days' }, { value: 'range', label: 'From – to' }]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.dates.map((dt, i) => (
            <div key={i} className="flex items-center gap-1">
              {s.dateMode === 'range' && i === 1 && <span className="px-1 text-sm text-ink-3">to</span>}
              <input type="date" aria-label={s.dateMode === 'range' ? (i === 0 ? 'From date' : 'To date') : `Date ${i + 1}`} className="field w-[168px]" value={dt} onChange={(e) => setDate(i, e.target.value)} />
              {s.dateMode === 'multiple' && s.dates.length > 2 && (
                <IconButton label={`Remove date ${i + 1}`} onClick={() => up((d) => { d.session.dates.splice(i, 1); })}><X className="size-4" /></IconButton>
              )}
            </div>
          ))}
          {s.dateMode === 'multiple' && (
            <Button size="sm" variant="ghost" icon={<CalendarPlus className="size-4" />} onClick={() => up((d) => { d.session.dates.push(''); })}>Add a day</Button>
          )}
        </div>
        <Preview>{formatDates(s)}</Preview>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] font-semibold">Duration<span className="ml-0.5 text-crimson">*</span></span>
          <Segmented
            label="Duration type"
            size="sm"
            value={s.durationMode}
            onChange={(v) => up((d) => { d.session.durationMode = v; })}
            options={[{ value: 'time', label: 'Start – end' }, { value: 'days', label: 'Days' }, { value: 'hours', label: 'Hours' }, { value: 'custom', label: 'Type it' }]}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {(s.durationMode === 'time' || s.durationMode === 'days') && (
            <>
              <label className="flex flex-col gap-1 text-xs text-ink-2">Starts<input type="time" className="field w-[140px]" value={s.startTime} onChange={(e) => up((d) => { d.session.startTime = e.target.value; })} /></label>
              <label className="flex flex-col gap-1 text-xs text-ink-2">Ends<input type="time" className="field w-[140px]" value={s.endTime} onChange={(e) => up((d) => { d.session.endTime = e.target.value; })} /></label>
            </>
          )}
          {s.durationMode === 'days' && (
            <label className="flex flex-col gap-1 text-xs text-ink-2">Number of days<input type="number" min={1} className="field w-[120px]" value={s.days} onChange={(e) => up((d) => { d.session.days = e.target.value; })} /></label>
          )}
          {s.durationMode === 'hours' && (
            <label className="flex flex-col gap-1 text-xs text-ink-2">Total hours<input type="number" min={1} className="field w-[120px]" value={s.hours} onChange={(e) => up((d) => { d.session.hours = e.target.value; })} /></label>
          )}
          {s.durationMode === 'custom' && (
            <input className="field max-w-md" aria-label="Duration" placeholder="e.g. 3 days (9:00 AM to 5:00 PM)" value={s.durationText} onChange={(e) => up((d) => { d.session.durationText = e.target.value; })} />
          )}
        </div>
        {s.durationMode === 'days' && <p className="text-xs text-ink-3">Times are optional: add them if every day had the same hours.</p>}
        <Preview>{formatDuration(s)}</Preview>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Level" required hint="As given on the attendance sheet.">
          <Segmented label="Level" value={s.level} onChange={(v) => up((d) => { d.session.level = v; })} options={LEVELS.map((l) => ({ value: l, label: `Level ${l}` }))} size="sm" />
        </Field>
        <Field label="Mode" required>
          <Segmented label="Mode" value={s.mode} onChange={(v) => up((d) => { d.session.mode = v; })} options={(['Offline', 'Online', 'Hybrid'] as const).map((m) => ({ value: m, label: m }))} />
        </Field>
      </div>

      {s.mode !== 'Online' && (
        <Field label="Venue" htmlFor="venue" required>
          <Combo id="venue" value={s.venue} onChange={(v) => up((d) => { d.session.venue = v; })} suggestions={[...VENUES, ...memory.venues]} placeholder="e.g. Anugraha Hall, AB-3" />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
            <Toggle checked={s.addCampus} onChange={(v) => up((d) => { d.session.addCampus = v; })} label={`Add “${CAMPUS_SUFFIX}”`} />
            <Preview>{formatVenue(s)}</Preview>
          </div>
        </Field>
      )}
      {s.mode !== 'Offline' && (
        <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
          <Field label="Platform" htmlFor="platform" required>
            <Combo id="platform" value={s.platform} onChange={(v) => up((d) => { d.session.platform = v; })} suggestions={PLATFORMS} placeholder="MS Teams" />
          </Field>
          <Field label="Meeting link" htmlFor="mlink">
            <input id="mlink" type="url" className="field" value={s.meetingLink} placeholder="https://teams.microsoft.com/…" onChange={(e) => up((d) => { d.session.meetingLink = e.target.value; })} />
          </Field>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Activity category" htmlFor="cat" required>
          <Select id="cat" label="Activity category" value={s.category} onChange={(v) => up((d) => { d.session.category = v; })} options={ACTIVITY_CATEGORIES} />
        </Field>
        <Field label="Activity led by" htmlFor="led" required>
          <Select id="led" label="Activity led by" value={s.ledBy} onChange={(v) => up((d) => { d.session.ledBy = v; })} options={LED_BY} />
        </Field>
      </div>
      <Field label="Theme" htmlFor="theme" required>
        <Select id="theme" label="Theme" value={s.theme} onChange={(v) => up((d) => { d.session.theme = v; })} options={THEMES} placeholder="Choose the IIC theme" />
      </Field>
    </Shell>
  );
}

// ---------- 2. objective ----------

export function ObjectiveSection({ r, up }: SectionProps) {
  const n = wordCount(r.objective);
  return (
    <Shell id="objective" r={r} up={up}>
      <Field label="Objective" htmlFor="obj" required counter={<Counter n={n} min={60} max={110} unit="words" />} hint="Cover (a) the purpose of the activity and (b) why it was organised. Use **double stars** to make words bold.">
        <TextArea id="obj" value={r.objective} className="min-h-[140px]" placeholder="To help students and faculty who are early-stage entrepreneurs move their ideas from…" onChange={(e) => up((d) => { d.objective = e.target.value; })} />
      </Field>
    </Shell>
  );
}

// ---------- 3. speakers ----------

export function SpeakersSection({ r, up, memory }: SectionProps) {
  const sp = r.speakers;
  return (
    <Shell
      id="speakers"
      r={r}
      up={up}
      toggle={<Toggle checked={sp.include} onChange={(v) => up((d) => { d.speakers.include = v; })} label="Include in the report" />}
    >
      {sp.include ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Heading in the report" htmlFor="sph">
              <Select id="sph" label="Heading in the report" value={sp.heading} onChange={(v) => up((d) => { d.speakers.heading = v; })} options={SPEAKER_HEADINGS} />
            </Field>
            {sp.list.length > 1 && (
              <div className="flex items-end pb-2">
                <Toggle checked={sp.numbered} onChange={(v) => up((d) => { d.speakers.numbered = v; })} label="Label rows “Speaker 1 -”, “Speaker 2 -”" />
              </div>
            )}
          </div>
          <p className="-mt-2 text-xs text-ink-3">{sp.list.length === 1 ? 'One speaker prints as a two-column table, as in the template.' : 'Several speakers print as one table with a row each.'}</p>
          <AnimatePresence initial={false}>
            {sp.list.map((s, i) => (
              <ListCard
                key={s.id}
                title={`Speaker ${i + 1}`}
                onRemove={sp.list.length > 1 ? () => up((d) => { d.speakers.list.splice(i, 1); }) : undefined}
                onUp={i > 0 ? () => up((d) => moveItem(d.speakers.list, i, -1)) : undefined}
                onDown={i < sp.list.length - 1 ? () => up((d) => moveItem(d.speakers.list, i, 1)) : undefined}
              >
                <div className="grid gap-4">
                  <div className="grid gap-3 sm:grid-cols-[110px_1fr]">
                    <Field label="Title" htmlFor={`sal-${s.id}`}>
                      <Select id={`sal-${s.id}`} label="Salutation" value={s.salutation} onChange={(v) => up((d) => { d.speakers.list[i].salutation = v; })} options={SALUTATIONS} placeholder="—" />
                    </Field>
                    <Field label="Name of the speaker" htmlFor={`spn-${s.id}`} hint="Capital first letter for every part of the name.">
                      <input id={`spn-${s.id}`} className="field" value={s.name} placeholder="Shailesh Rao" onChange={(e) => up((d) => { d.speakers.list[i].name = e.target.value; })} onBlur={() => up((d) => nameBlur(d.speakers.list[i]))} />
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Designation" htmlFor={`spd-${s.id}`}>
                      <input id={`spd-${s.id}`} className="field" value={s.designation} placeholder="Founder and General Partner" onChange={(e) => up((d) => { d.speakers.list[i].designation = e.target.value; })} />
                    </Field>
                    <Field label="Organisation / institution" htmlFor={`spo-${s.id}`}>
                      <Combo id={`spo-${s.id}`} value={s.organization} onChange={(v) => up((d) => { d.speakers.list[i].organization = v; })} suggestions={['Amrita Vishwa Vidyapeetham, Coimbatore Campus', ...memory.organisations]} placeholder="Arc180 Ventures" />
                    </Field>
                  </div>
                  <Field label="Brief about the speaker" htmlFor={`spa-${s.id}`} counter={<span>{wordCount(s.about)} words</span>} hint="Achievements, awards and life’s work, in 2–4 lines.">
                    <TextArea id={`spa-${s.id}`} value={s.about} placeholder="He served as Managing Director of Google India, where he…" onChange={(e) => up((d) => { d.speakers.list[i].about = e.target.value; })} />
                  </Field>
                </div>
              </ListCard>
            ))}
          </AnimatePresence>
          <AddButton icon={<UserPlus className="size-4" />} onClick={() => up((d) => { d.speakers.list.push(newSpeaker()); if (d.speakers.list.length === 2) d.speakers.numbered = true; })}>Add another speaker</AddButton>
        </>
      ) : (
        <p className="rounded-2xl border border-dashed border-line-2 bg-white/60 p-5 text-sm text-ink-2">This section is left out of the report. Switch it on if the activity had an expert or speaker.</p>
      )}
    </Shell>
  );
}

// ---------- 4. description ----------

export function DescriptionSection({ r, up }: SectionProps) {
  const words = wordCount([r.description.intro, ...r.description.points.map((p) => p.text)].join(' '));
  const [intro, setIntro] = useState(!!r.description.intro);
  return (
    <Shell id="description" r={r} up={up}>
      <Field label="Points" required counter={<Counter n={words} min={150} max={200} unit="words" />} hint="Enter starts a new point, Backspace at the start joins it to the one above. Paste a list from Word and it splits into points. Ctrl+B makes the selected words bold.">
        <PointsEditor value={r.description.points} onChange={(v) => up((d) => { d.description.points = v; })} placeholder="The session began with…" />
      </Field>
      {intro ? (
        <Field label="Opening paragraph (optional)" htmlFor="dintro">
          <TextArea id="dintro" value={r.description.intro} placeholder="A sentence printed above the points." onChange={(e) => up((d) => { d.description.intro = e.target.value; })} />
        </Field>
      ) : (
        <button type="button" className="w-fit text-[13px] font-semibold text-indigo hover:underline" onClick={() => setIntro(true)}>Add a paragraph above the points</button>
      )}
    </Shell>
  );
}

// ---------- 5. participants ----------

export function ParticipantsSection({ r, up }: SectionProps) {
  const p = r.participants;
  const total = [p.students, p.staff, p.external].reduce((a, b) => a + (parseInt(b, 10) || 0), 0);
  const box = (key: 'students' | 'staff' | 'external', label: string) => (
    <label className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4 focus-within:border-indigo">
      <span className="text-[13px] font-semibold text-ink-2">{label}</span>
      <input
        inputMode="numeric"
        aria-label={label}
        value={p[key]}
        placeholder="0"
        onChange={(e) => up((d) => { d.participants[key] = e.target.value.replace(/[^\d+]/g, ''); })}
        className="w-full bg-transparent font-display text-[40px] leading-none font-semibold tracking-tight text-ink outline-none placeholder:text-line-2"
      />
    </label>
  );
  return (
    <Shell id="participants" r={r} up={up}>
      <div className="grid gap-3 sm:grid-cols-3">
        {box('students', 'No. of student participation')}
        {box('staff', 'No. of staff participation')}
        {box('external', 'No. of external participation')}
      </div>
      <p className="text-sm text-ink-2">Total: <span className="font-semibold text-ink">{total}</span> participants. Numbers should match the signed attendance sheet.</p>
      <Field label="Note below the table (optional)" htmlFor="pnote" hint="For example, how many teams presented.">
        <TextArea id="pnote" value={p.note} onChange={(e) => up((d) => { d.participants.note = e.target.value; })} placeholder="The presentations from approximately 90 teams were…" />
      </Field>
    </Shell>
  );
}

// ---------- 6. highlights ----------

export function HighlightsSection({ r, up }: SectionProps) {
  const n = r.highlights.filter((x) => x.text.trim()).length;
  return (
    <Shell id="highlights" r={r} up={up}>
      <Field label="Highlights" counter={<Counter n={n} min={5} max={8} unit="points" />} hint="Short points: important moments, insights and how participants engaged.">
        <PointsEditor value={r.highlights} onChange={(v) => up((d) => { d.highlights = v; })} placeholder="Direct interaction with…" />
      </Field>
    </Shell>
  );
}

// ---------- 7. outcome ----------

export function OutcomeSection({ r, up }: SectionProps) {
  const [intro, setIntro] = useState(!!r.outcome.intro);
  return (
    <Shell id="outcome" r={r} up={up}>
      <Field label="What participants gained" required hint="Write it so it reflects the KPIs entered for this activity on the IIC portal.">
        <PointsEditor value={r.outcome.points} onChange={(v) => up((d) => { d.outcome.points = v; })} placeholder="Participants understood how to…" />
      </Field>
      {intro ? (
        <Field label="Paragraph above the points (optional)" htmlFor="ointro">
          <TextArea id="ointro" value={r.outcome.intro} onChange={(e) => up((d) => { d.outcome.intro = e.target.value; })} />
        </Field>
      ) : (
        <button type="button" className="w-fit text-[13px] font-semibold text-indigo hover:underline" onClick={() => setIntro(true)}>Write it as a paragraph instead, or add one above the points</button>
      )}
    </Shell>
  );
}

// ---------- 8. KPI ----------

export function KpiSection({ r, up }: SectionProps) {
  const k = r.kpi;
  const [preset, setPreset] = useState<TablePresetId>('teams');
  return (
    <Shell id="kpi" r={r} up={up} toggle={<Toggle checked={k.include} onChange={(v) => up((d) => { d.kpi.include = v; })} label="Include in the report" />}>
      {k.include ? (
        <>
          <Field label="Headline (optional)" htmlFor="kh" hint="A one-line result printed in bold, e.g. “9 Functional Prototypes developed and demonstrated”.">
            <input id="kh" className="field" value={k.headline} onChange={(e) => up((d) => { d.kpi.headline = e.target.value; })} />
          </Field>
          <Field label="KPI points" hint="Put the value in bold with **double stars**, e.g. Number of ideas evaluated – **177**. Tab makes a numbered sub-point (for names of mentors).">
            <PointsEditor levels value={k.points} onChange={(v) => up((d) => { d.kpi.points = v; })} placeholder="Number of participants trained – **350+**" />
          </Field>
          <div className="flex flex-col gap-4">
            <AnimatePresence initial={false}>
              {k.tables.map((t, i) => (
                <motion.div key={t.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl border border-line bg-white p-4">
                  <TableEditor value={t} onChange={(nt) => up((d) => { d.kpi.tables[i] = nt; })} onDelete={() => up((d) => { d.kpi.tables.splice(i, 1); })} />
                </motion.div>
              ))}
            </AnimatePresence>
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line-2 p-3">
              <span className="text-[13px] font-semibold text-ink-2">Add a table:</span>
              <Select className="w-60" label="Table type to add" value={preset} onChange={(v) => setPreset(v as TablePresetId)} options={TABLE_PRESETS.map((p) => ({ value: p.id, label: p.name }))} />
              <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => up((d) => { d.kpi.tables.push(newTable(preset, 3)); })}>Add table</Button>
            </div>
          </div>
          <Field label="Note below (optional)" htmlFor="kn" hint="e.g. where the identified start-ups will be pre-incubated.">
            <TextArea id="kn" value={k.note} onChange={(e) => up((d) => { d.kpi.note = e.target.value; })} />
          </Field>
        </>
      ) : (
        <p className="rounded-2xl border border-dashed border-line-2 bg-white/60 p-5 text-sm text-ink-2">The KPI section is left out of the report.</p>
      )}
    </Shell>
  );
}

// ---------- 9. feedback ----------

export function FeedbackSection({ r, up }: SectionProps) {
  const f = r.feedback;
  const n = f.list.filter((x) => x.text.trim()).length;
  return (
    <Shell id="feedback" r={r} up={up}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Heading in the report" htmlFor="fbh" className="w-64">
          <Select id="fbh" label="Heading" value={f.heading} onChange={(v) => up((d) => { d.feedback.heading = v; })} options={['Feedback / Reflection', 'Feedback']} />
        </Field>
        <span className="pb-2 font-mono text-[11px]"><Counter n={n} min={2} max={3} unit="entries" /></span>
      </div>
      <AnimatePresence initial={false}>
        {f.list.map((x, i) => (
          <ListCard key={x.id} title={`Participant ${i + 1}`} onRemove={() => up((d) => { d.feedback.list.splice(i, 1); })} onUp={i > 0 ? () => up((d) => moveItem(d.feedback.list, i, -1)) : undefined}>
            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-[1.3fr_0.8fr_1.2fr]">
                <Field label="Name" htmlFor={`fn-${x.id}`}>
                  <input id={`fn-${x.id}`} className="field" value={x.name} placeholder="Ananya R" onChange={(e) => up((d) => { d.feedback.list[i].name = e.target.value; })} onBlur={() => up((d) => { d.feedback.list[i].name = titleCaseName(d.feedback.list[i].name); })} />
                </Field>
                <Field label="Year" htmlFor={`fy-${x.id}`}>
                  <Select id={`fy-${x.id}`} label="Year of study" value={x.year} onChange={(v) => up((d) => { d.feedback.list[i].year = v; })} options={YEARS} placeholder="Year" />
                </Field>
                <Field label="Programme" htmlFor={`fp-${x.id}`}>
                  <Combo id={`fp-${x.id}`} value={x.programme} onChange={(v) => up((d) => { d.feedback.list[i].programme = v; })} suggestions={PROGRAMMES} placeholder="B.Tech CSE" />
                </Field>
              </div>
              <Field label="Feedback in their words" htmlFor={`ft-${x.id}`}>
                <TextArea id={`ft-${x.id}`} value={x.text} placeholder="The 3-3-5 activity was the part I enjoyed the most…" onChange={(e) => up((d) => { d.feedback.list[i].text = e.target.value; })} />
              </Field>
            </div>
          </ListCard>
        ))}
      </AnimatePresence>
      <AddButton icon={<UserPlus className="size-4" />} onClick={() => up((d) => { d.feedback.list.push(newFeedback()); })}>Add feedback</AddButton>
    </Shell>
  );
}

// ---------- 10. team ----------

export function TeamSection({ r, up, memory }: SectionProps) {
  return (
    <Shell id="team" r={r} up={up}>
      <AnimatePresence initial={false}>
        {r.team.map((m, i) => (
          <ListCard
            key={m.id}
            title={m.role || `Member ${i + 1}`}
            onRemove={() => up((d) => { d.team.splice(i, 1); })}
            onUp={i > 0 ? () => up((d) => moveItem(d.team, i, -1)) : undefined}
            onDown={i < r.team.length - 1 ? () => up((d) => moveItem(d.team, i, 1)) : undefined}
          >
            <div className="grid gap-3 sm:grid-cols-[1fr_96px_1.3fr_1.3fr]">
              <Field label="Role in activity" htmlFor={`tr-${m.id}`}>
                <Combo id={`tr-${m.id}`} value={m.role} onChange={(v) => up((d) => { d.team[i].role = v; })} suggestions={ROLES} placeholder="Student Coordinator" />
              </Field>
              <Field label="Title" htmlFor={`ts-${m.id}`}>
                <Select id={`ts-${m.id}`} label="Salutation" value={m.salutation} onChange={(v) => up((d) => { d.team[i].salutation = v; })} options={['', ...SALUTATIONS].map((x) => ({ value: x, label: x || 'None' }))} placeholder="—" />
              </Field>
              <Field label="Full name" htmlFor={`tn-${m.id}`}>
                <Combo id={`tn-${m.id}`} value={m.name} onChange={(v) => up((d) => { d.team[i].name = v; })} onBlur={() => up((d) => nameBlur(d.team[i]))} suggestions={memory.names} placeholder="Ramaguru Radhakrishnan" />
              </Field>
              <Field label="Designation or year (optional)" htmlFor={`td-${m.id}`}>
                <Combo id={`td-${m.id}`} value={m.detail} onChange={(v) => up((d) => { d.team[i].detail = v; })} suggestions={memory.details} placeholder="2nd yr B. Tech CSE" />
              </Field>
            </div>
          </ListCard>
        ))}
      </AnimatePresence>
      <div className="flex flex-wrap gap-2">
        {['Faculty Coordinator', 'Student Coordinator', 'Event Manager', 'Social Media Coordinator'].map((role) => (
          <AddButton key={role} icon={<UserPlus className="size-4" />} onClick={() => up((d) => { d.team.push(newMember({ role })); })}>{role}</AddButton>
        ))}
      </div>
    </Shell>
  );
}

// ---------- 11. photos ----------

export function PhotosSection({ r, up }: SectionProps) {
  const ph = r.photos;
  const onFile = (i: number) => async (f: File) => {
    try {
      const { id, gps } = await saveImage(f);
      const old = r.photos.list[i]?.imageId;
      up((d) => {
        const p = d.photos.list[i];
        p.imageId = id;
        p.gpsFound = gps;
        if (gps && !d.photos.list.some((x) => x.geotagged)) p.geotagged = true;
      });
      if (old) deleteFile(old);
      if (gps) toast.ok('Location data found in this photo. It is marked as the geotagged photo.');
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <Shell id="photos" r={r} up={up} extraHint={<p className="flex items-center gap-2 text-[13px] text-ink-2"><MapPin className="size-4 text-saffron" /> Tick the geotagged photo, e.g. one taken with GPS Map Camera. Photos with GPS data are found automatically.</p>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {ph.list.map((p, i) => (
          <div key={p.id} className="flex flex-col gap-2">
            <ImageDrop
              imageId={p.imageId}
              guide={PHOTO_GUIDES[i] ?? `Photo ${i + 1}`}
              onFile={onFile(i)}
              onRemove={() => { if (p.imageId) deleteFile(p.imageId); up((d) => { d.photos.list[i].imageId = null; d.photos.list[i].geotagged = false; }); }}
              badge={<GeoBadge on={p.geotagged} />}
              fit={ph.crop ? 'cover' : 'contain'}
            />
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-ink-2">
                <input type="checkbox" className="size-4 accent-[#2b3192]" checked={p.geotagged} disabled={!p.imageId} onChange={(e) => up((d) => { d.photos.list[i].geotagged = e.target.checked; })} />
                Geotagged{p.gpsFound && <span className="text-xs text-ok">· GPS found</span>}
              </label>
              {ph.list.length > 4 && (
                <IconButton label={`Remove photo slot ${i + 1}`} onClick={() => { if (p.imageId) deleteFile(p.imageId); up((d) => { d.photos.list.splice(i, 1); }); }}><X className="size-4" /></IconButton>
              )}
            </div>
            {ph.showCaptions && (
              <input className="field" aria-label={`Caption for photo ${i + 1}`} value={p.caption} placeholder={PHOTO_GUIDES[i] ?? 'Caption'} onChange={(e) => up((d) => { d.photos.list[i].caption = e.target.value; })} />
            )}
          </div>
        ))}
      </div>
      <AddButton icon={<ImageIcon className="size-4" />} onClick={() => up((d) => { d.photos.list.push(newPhoto(), newPhoto()); })}>Add two more photo slots</AddButton>
      <div className="grid gap-4 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
        <Toggle checked={ph.crop} onChange={(v) => up((d) => { d.photos.crop = v; })} label="Crop photos to the same size" description="Keeps the 2 × 2 grid tidy. Turn off to show each photo whole." />
        <Toggle checked={ph.showCaptions} onChange={(v) => up((d) => { d.photos.showCaptions = v; })} label="Print a caption under each photo" />
      </div>
    </Shell>
  );
}

// ---------- 12. social ----------

export function SocialSection({ r, up }: SectionProps) {
  const onFile = (i: number) => async (f: File) => {
    try {
      const { id } = await saveImage(f);
      const old = r.social.list[i]?.imageId;
      up((d) => { d.social.list[i].imageId = id; });
      if (old) deleteFile(old);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <Shell id="social" r={r} up={up}>
      <div className="rounded-2xl border border-saffron/50 bg-saffron-soft/60 p-4 text-[13px] leading-relaxed text-ink-2">
        <p className="font-semibold text-ink">Before you add the screenshots, check that each post:</p>
        <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
          {['is on the institute’s official handle', 'tags AICTE, MIC and MoE', 'shows the IIC logo', 'links to the live post below the screenshot'].map((t) => (
            <li key={t} className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-saffron" />{t}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-3">If a post is missing the tags or the IIC logo, contact the social media coordinator before submitting.</p>
      </div>
      <AnimatePresence initial={false}>
        {r.social.list.map((p, i) => {
          const kind = POST_KINDS.find((k) => k.value === p.kind)!;
          return (
            <ListCard key={p.id} title={kind.label} onRemove={() => { if (p.imageId) deleteFile(p.imageId); up((d) => { d.social.list.splice(i, 1); }); }} onUp={i > 0 ? () => up((d) => moveItem(d.social.list, i, -1)) : undefined}>
              <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
                <ImageDrop imageId={p.imageId} guide="Screenshot of the post" aspect="4 / 5" fit="contain" onFile={onFile(i)} onRemove={() => { if (p.imageId) deleteFile(p.imageId); up((d) => { d.social.list[i].imageId = null; }); }} />
                <div className="flex flex-col gap-3">
                  <Field label="Type" htmlFor={`pk-${p.id}`}>
                    <Select id={`pk-${p.id}`} label="Post type" value={p.kind} onChange={(v) => up((d) => { const k = POST_KINDS.find((x) => x.value === v)!; d.social.list[i].kind = k.value; if (!d.social.list[i].label || POST_KINDS.some((x) => x.defaultLabel === d.social.list[i].label)) d.social.list[i].label = k.defaultLabel; })} options={POST_KINDS.map((k) => ({ value: k.value, label: k.label }))} />
                  </Field>
                  <Field label="Link to the post" htmlFor={`pl-${p.id}`}>
                    <input id={`pl-${p.id}`} type="url" className="field" value={p.link} placeholder="https://www.instagram.com/p/…" onChange={(e) => up((d) => { d.social.list[i].link = e.target.value.trim(); })} />
                  </Field>
                  <Field label="Link text under the screenshot" htmlFor={`pt-${p.id}`}>
                    <input id={`pt-${p.id}`} className="field" value={p.label} placeholder={kind.defaultLabel} onChange={(e) => up((d) => { d.social.list[i].label = e.target.value; })} />
                  </Field>
                </div>
              </div>
            </ListCard>
          );
        })}
      </AnimatePresence>
      <div className="flex flex-wrap gap-2">
        {POST_KINDS.map((k) => (
          <AddButton key={k.value} onClick={() => up((d) => { d.social.list.push(newPost(k.value, k.defaultLabel)); })}>{k.label}</AddButton>
        ))}
      </div>
    </Shell>
  );
}

// ---------- 13. attendance ----------

function PdfThumb({ fileId }: { fileId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const f = await getFile(fileId);
      if (!f || !alive) return;
      const doc = await openPdf(await f.blob.arrayBuffer());
      const c = await renderPage(doc, 1, 180);
      if (alive && ref.current) { ref.current.innerHTML = ''; c.className = 'h-full w-full object-contain'; ref.current.appendChild(c); }
      closePdf(doc);
    })().catch(() => {});
    return () => { alive = false; };
  }, [fileId]);
  return <div ref={ref} className="grid h-full w-full place-items-center bg-desk text-ink-3"><FileText className="size-6" /></div>;
}

function ImgThumb({ fileId }: { fileId: string }) {
  const url = useFileUrl(fileId);
  return url ? <img src={url} alt="" className="h-full w-full object-contain" /> : null;
}

export function AttendanceSection({ r, up }: SectionProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const add = async (files: FileList | File[]) => {
    setBusy(true);
    for (const f of [...files]) {
      try {
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
          const { id, pages } = await savePdf(f);
          up((d) => { d.attendance.list.push(newAttachment({ fileId: id, name: f.name, type: 'pdf', pages })); });
        } else {
          const { id } = await saveImage(f);
          up((d) => { d.attendance.list.push(newAttachment({ fileId: id, name: f.name, type: 'image' })); });
        }
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    setBusy(false);
  };
  return (
    <Shell id="attendance" r={r} up={up}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
        className={cx('flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition-colors', over ? 'border-indigo bg-indigo-soft/60' : 'border-line-2 bg-white hover:border-indigo')}
      >
        <Paperclip className="size-6 text-indigo" />
        <span className="font-semibold">{busy ? 'Adding…' : 'Drop the signed attendance sheet here'}</span>
        <span className="text-xs text-ink-3">PDF scans or photos of each page. PDFs are attached page for page at the end of the report.</span>
        <input ref={input} type="file" multiple accept="application/pdf,image/*" hidden onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ''; }} />
      </div>
      <AnimatePresence initial={false}>
        {r.attendance.list.map((a, i) => (
          <motion.div key={a.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-4 rounded-2xl border border-line bg-white p-3">
            <div className="h-20 w-16 shrink-0 overflow-hidden rounded-md border border-line">{a.type === 'pdf' ? <PdfThumb fileId={a.fileId} /> : <ImgThumb fileId={a.fileId} />}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{a.name}</p>
              <p className="text-xs text-ink-3">{a.type === 'pdf' ? `PDF · ${a.pages ?? 1} page${(a.pages ?? 1) === 1 ? '' : 's'}` : 'Photo · 1 page'}</p>
            </div>
            <div className="flex">
              {i > 0 && <IconButton label="Move up" onClick={() => up((d) => moveItem(d.attendance.list, i, -1))}><ArrowUp className="size-4" /></IconButton>}
              <IconButton label={`Remove ${a.name}`} onClick={() => { deleteFile(a.fileId); up((d) => { d.attendance.list.splice(i, 1); }); }}><Trash2 className="size-4" /></IconButton>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      <p className="text-xs text-ink-3">Make sure the attendance for the event is available with the IIC team before you submit.</p>
    </Shell>
  );
}

// ---------- extras ----------

export function ExtrasSection({ r, up }: SectionProps) {
  return (
    <Shell id="extras" r={r} up={up}>
      <AnimatePresence initial={false}>
        {r.extras.map((x, i) => (
          <ListCard key={x.id} title={x.title || `Additional section ${i + 1}`} onRemove={() => up((d) => { d.extras.splice(i, 1); })}>
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_240px]">
                <Field label="Heading" htmlFor={`xt-${x.id}`}>
                  <input id={`xt-${x.id}`} className="field" value={x.title} placeholder="Judges" onChange={(e) => up((d) => { d.extras[i].title = e.target.value; })} />
                </Field>
                <Field label="Place it after" htmlFor={`xa-${x.id}`}>
                  <Select id={`xa-${x.id}`} label="Place it after" value={x.after} onChange={(v) => up((d) => { d.extras[i].after = v as SectionId; })} options={SECTIONS.map((s) => ({ value: s.id, label: s.short }))} />
                </Field>
              </div>
              <Segmented label="Content type" size="sm" value={x.kind} onChange={(v) => up((d) => { d.extras[i].kind = v; })} options={[{ value: 'table', label: 'Table' }, { value: 'points', label: 'Points' }, { value: 'text', label: 'Paragraph' }]} />
              {x.kind === 'table' && <TableEditor showTitle={false} value={x.table} onChange={(t) => up((d) => { d.extras[i].table = t; })} />}
              {x.kind === 'points' && <PointsEditor levels value={x.points} onChange={(v) => up((d) => { d.extras[i].points = v; })} />}
              {x.kind === 'text' && <TextArea aria-label="Paragraph" value={x.text} onChange={(e) => up((d) => { d.extras[i].text = e.target.value; })} />}
            </div>
          </ListCard>
        ))}
      </AnimatePresence>
      <div className="flex flex-wrap gap-2">
        <AddButton onClick={() => up((d) => { d.extras.push(newExtra({ title: 'Judges', after: 'speakers', table: newTable('judges', 3) })); })}>Judges table</AddButton>
        <AddButton onClick={() => up((d) => { d.extras.push(newExtra({ title: 'Jury Panels', after: 'speakers', table: newTable('jury', 3) })); })}>Jury panels</AddButton>
        <AddButton onClick={() => up((d) => { d.extras.push(newExtra({ title: 'Participation split-up', after: 'participants', table: newTable('split', 3) })); })}>Participation split-up</AddButton>
        <AddButton onClick={() => up((d) => { d.extras.push(newExtra({ title: '', after: 'kpi', kind: 'table', table: newTable('custom', 3) })); })}>Blank section</AddButton>
      </div>
    </Shell>
  );
}

export const SECTION_FORMS: Record<SectionId | 'extras', (p: SectionProps) => ReactNode> = {
  session: SessionSection,
  objective: ObjectiveSection,
  speakers: SpeakersSection,
  description: DescriptionSection,
  participants: ParticipantsSection,
  highlights: HighlightsSection,
  outcome: OutcomeSection,
  kpi: KpiSection,
  feedback: FeedbackSection,
  team: TeamSection,
  photos: PhotosSection,
  social: SocialSection,
  attendance: AttendanceSection,
  extras: ExtrasSection,
};

export { formatDate };
