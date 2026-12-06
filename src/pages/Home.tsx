import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight, Copy, Download, FileUp, Lightbulb, Mic2, MoreHorizontal, Presentation, Scale, Search, Settings2, Sparkles, Trash2,
  Trophy, Wrench, FileText,
} from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import amritaLogo from '../assets/amrita-logo.png';
import iicLogo from '../assets/iic-logo.png';
import { completionScore } from '../checks/completeness';
import { SettingsDialog } from '../editor/SettingsDialog';
import { download, draftBlob, fileIdsOf, readDraft } from '../export/draft';
import { buildDoc } from '../model/doc';
import { PRESETS, reportFromPreset, sampleReport } from '../model/factory';
import { formatDates } from '../model/format';
import { QUARTERS } from '../model/options';
import type { PresetId, Report } from '../model/types';
import { Sheet } from '../preview/Sheet';
import { deleteFile } from '../store/db';
import { useStore } from '../store/store';
import { Button, IconButton, cx } from '../ui/controls';
import { Menu, MenuItem, confirmDialog, toast } from '../ui/overlay';
import { Select } from '../ui/Select';
import { navigate } from '../router';

const PRESET_ICON: Record<PresetId, ReactNode> = {
  talk: <Mic2 className="size-5" />,
  workshop: <Wrench className="size-5" />,
  hackathon: <Trophy className="size-5" />,
  expo: <Presentation className="size-5" />,
  ipr: <Scale className="size-5" />,
  blank: <FileText className="size-5" />,
};

function heroSheets() {
  const front = sampleReport();
  const mid = reportFromPreset('hackathon');
  mid.title = 'Intra Institutional Start-up Competition and Reward Best Start-ups – Agentic AI Hackathon';
  Object.assign(mid.session, { dates: ['2026-07-25', '2026-07-26'], dateMode: 'multiple', durationMode: 'time', startTime: '12:00', endTime: '12:00', level: '4', venue: 'Amriteswari Hall & Academic Block 3', ledBy: 'Institute Council', theme: 'Safe and Trusted AI' });
  mid.objective = 'To give students hands-on experience in building real-world solutions with Agentic AI and the Model Context Protocol, and to support student innovators through prizes, platform credits and incubation.';
  const back = reportFromPreset('ipr');
  back.title = 'Workshop: Protecting IPR and IP Management for Start-ups';
  Object.assign(back.session, { dates: ['2026-04-27'], durationMode: 'time', startTime: '09:00', endTime: '12:00', level: '1', venue: 'Anugraha Hall, AB - 3', ledBy: 'Student Council' });
  return [back, mid, front].map((r) => buildDoc(r, { mode: 'export', justify: true }));
}

function SheetStack() {
  const sheets = useMemo(heroSheets, []);
  const pose = [
    { rotate: -9, x: -86, y: 26 },
    { rotate: -3, x: -26, y: 8 },
    { rotate: 4, x: 44, y: 0 },
  ];
  return (
    <motion.div className="relative mx-auto h-[420px] w-[330px] sm:h-[480px] sm:w-[372px] lg:scale-[0.8] lg:origin-center xl:scale-100" initial="stacked" animate="fanned" whileHover="spread">
      {sheets.map((blocks, i) => (
        <motion.div
          key={i}
          className="absolute inset-0 origin-bottom overflow-hidden rounded-[3px] bg-white shadow-[0_24px_60px_-20px_rgb(23_26_61/0.45)]"
          variants={{
            stacked: { rotate: 0, x: 0, y: 40, opacity: 0 },
            fanned: { ...pose[i], opacity: 1, transition: { type: 'spring', stiffness: 90, damping: 16, delay: 0.15 + i * 0.12 } },
            spread: { rotate: pose[i].rotate * 1.35, x: pose[i].x * 1.3, y: pose[i].y - (i === 2 ? 10 : 0), transition: { type: 'spring', stiffness: 160, damping: 18 } },
          }}
        >
          <div className="pointer-events-none origin-top-left scale-[0.405] sm:scale-[0.456]" style={{ width: 816 }}>
            <Sheet blocks={blocks} justify />
          </div>
        </motion.div>
      ))}
      <motion.div
        initial={{ opacity: 0, scale: 0.6, rotate: -12 }}
        animate={{ opacity: 1, scale: 1, rotate: -8 }}
        transition={{ delay: 0.9, type: 'spring', stiffness: 220, damping: 14 }}
        className="absolute -right-4 bottom-10 rounded-full bg-saffron px-4 py-2 font-mono text-[11px] font-bold tracking-wider text-ink shadow-pop sm:-right-10"
      >
        Q4 …_Final.pdf
      </motion.div>
    </motion.div>
  );
}

function Ring({ value }: { value: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-11 shrink-0 place-items-center">
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--color-desk-2)" strokeWidth="4" />
        <motion.circle cx="20" cy="20" r={r} fill="none" stroke={value === 100 ? 'var(--color-ok)' : 'var(--color-indigo)'} strokeWidth="4" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <span className="font-mono text-[10px] font-semibold text-ink-2">{value}%</span>
    </div>
  );
}

function ago(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function ReportCard({ r }: { r: Report }) {
  const [menu, setMenu] = useState(false);
  const duplicate = useStore((s) => s.duplicate);
  const remove = useStore((s) => s.remove);
  const score = useMemo(() => completionScore(r), [r]);
  const date = formatDates(r.session);
  return (
    <motion.li layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.22 }} className="group relative">
      <button onClick={() => navigate(`/r/${r.id}`)} className="flex h-full w-full flex-col gap-4 rounded-2xl border border-line bg-white p-5 text-left transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-2 hover:shadow-[0_18px_40px_-20px_rgb(23_26_61/0.35)]">
        <div className="flex items-start gap-3 pr-8">
          <Ring value={score} />
          <div className="min-w-0">
            <p className="line-clamp-2 font-display text-[17px] leading-snug font-semibold tracking-tight">{r.title.replace(/\*\*/g, '') || 'Untitled report'}</p>
            <p className="mt-1 text-xs text-ink-3">{date || 'No date yet'}</p>
          </div>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-1.5">
          {r.quarter && <span className="rounded-md bg-ink px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">{r.quarter}</span>}
          {r.session.theme && <span className="truncate rounded-md bg-indigo-soft px-2 py-0.5 text-[11px] font-semibold text-indigo">{r.session.theme}</span>}
          <span className="ml-auto text-[11px] text-ink-3">Edited {ago(r.updatedAt)}</span>
        </div>
      </button>
      <div className="absolute top-3 right-3">
        <IconButton label="More actions" onClick={() => setMenu((m) => !m)} aria-haspopup="menu"><MoreHorizontal className="size-4" /></IconButton>
        <Menu open={menu} onClose={() => setMenu(false)}>
          <MenuItem icon={<Copy className="size-4" />} title="Duplicate" sub="Start the next report from this one" onClick={() => { setMenu(false); const id = duplicate(r.id); if (id) toast.ok('Copy created.'); }} />
          <MenuItem icon={<Download className="size-4" />} title="Download draft file" sub="Includes photos and attachments" onClick={async () => { setMenu(false); const d = await draftBlob(r); download(d.blob, d.name); }} />
          <MenuItem icon={<Trash2 className="size-4" />} title="Delete" sub="Removes it from this browser" onClick={async () => {
            setMenu(false);
            if (!(await confirmDialog({ title: 'Delete this report?', body: <>“{r.title || 'Untitled report'}” and its photos will be removed from this browser. This cannot be undone. Download the draft file first if you may need it.</>, confirm: 'Delete report', danger: true }))) return;
            await remove(r.id);
            fileIdsOf(r).forEach((f) => deleteFile(f));
            toast.ok('Report deleted.');
          }} />
        </Menu>
      </div>
    </motion.li>
  );
}

export function Home() {
  const reports = useStore((s) => s.reports);
  const loaded = useStore((s) => s.loaded);
  const add = useStore((s) => s.add);
  const [q, setQ] = useState('');
  const [quarter, setQuarter] = useState('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const presetsRef = useRef<HTMLElement>(null);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return Object.values(reports)
      .filter((r) => quarter === 'all' || r.quarter === quarter)
      .filter((r) => !term || [r.title, r.session.theme, r.session.venue, ...r.speakers.list.map((s) => s.name)].join(' ').toLowerCase().includes(term))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [reports, q, quarter]);

  const start = (p: PresetId) => navigate(`/r/${add(reportFromPreset(p))}`);
  const openSample = () => navigate(`/r/${add(sampleReport())}`);
  const importDraft = async (files: FileList | null) => {
    for (const f of [...(files ?? [])]) {
      try {
        const r = await readDraft(f);
        add(r);
        toast.ok(`Opened “${r.title || f.name}”.`);
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
  };
  const wipe = async () => {
    if (!(await confirmDialog({ title: 'Delete every report?', body: `All ${Object.keys(reports).length} reports, with their photos and attachments, will be removed from this browser. This cannot be undone.`, confirm: 'Delete everything', danger: true }))) return;
    const { remove } = useStore.getState();
    for (const r of Object.values(reports)) { await remove(r.id); fileIdsOf(r).forEach((f) => deleteFile(f)); }
    setSettingsOpen(false);
    toast.ok('All reports deleted.');
  };

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-4 pt-4 sm:gap-4 sm:px-8 sm:pt-5">
        <div className="flex min-w-0 items-center gap-3 rounded-2xl bg-white px-3 py-2 shadow-[0_1px_2px_rgb(23_26_61/0.06)] sm:gap-4 sm:px-4 sm:py-2.5">
          <img src={amritaLogo} alt="Amrita Vishwa Vidyapeetham, Coimbatore Campus" className="h-6 w-auto sm:h-10" />
          <span className="h-6 w-px shrink-0 bg-line sm:h-8" aria-hidden />
          <img src={iicLogo} alt="Institution’s Innovation Council, Ministry of Education Initiative" className="h-6 w-auto sm:h-10" />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" icon={<FileUp className="size-4" />} onClick={() => importInput.current?.click()}><span className="hidden sm:inline">Open draft file</span></Button>
          <IconButton label="Settings" className="size-10 bg-white" onClick={() => setSettingsOpen(true)}><Settings2 className="size-5" /></IconButton>
          <input ref={importInput} type="file" accept=".json,application/json" multiple hidden onChange={(e) => { importDraft(e.target.files); e.target.value = ''; }} />
        </div>
      </header>

      {/* hero */}
      <section className="mx-auto grid max-w-[1240px] items-center gap-14 overflow-x-clip px-5 pt-12 pb-16 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-6 lg:pt-16">
        <div>
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="font-mono text-[12px] font-medium tracking-[0.16em] text-crimson uppercase">
            IIC 8.0 · Activity reporting
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="mt-4 font-display text-[40px] leading-[1.02] font-semibold tracking-[-0.03em] text-ink sm:text-[60px] lg:text-[52px] xl:text-[64px]">
            Fill the template once.
            <br />
            <span className="bg-gradient-to-r from-indigo via-[#7b2f8f] to-crimson bg-clip-text text-transparent">Download PDF or Word.</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14, duration: 0.5 }} className="mt-6 max-w-[54ch] text-[17px] lg:max-w-[46ch] xl:max-w-[54ch] leading-relaxed text-ink-2">
            Enter the session details, points, people and photos. The page fills in on the IIC 8.0 layout as you type, and the checks catch missing sections, spacing, name style and grammar before you submit.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" variant="primary" onClick={() => presetsRef.current?.scrollIntoView({ behavior: 'smooth' })}>Start a new report <ArrowRight className="size-4" /></Button>
            <Button size="lg" variant="secondary" icon={<Sparkles className="size-4 text-saffron" />} onClick={openSample}>Open a filled-in example</Button>
          </motion.div>
          <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-3 text-[13px] text-ink-2 sm:grid-cols-3">
            {['Dropdowns for every portal field', 'Dates and durations formatted for you', 'Paste a list, get bullet points', 'Geotag found in photo data', 'Attendance PDF added as annexure', 'Saved as you type, offline'].map((t) => (
              <li key={t} className="flex items-start gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-saffron" />{t}</li>
            ))}
          </motion.ul>
        </div>
        <SheetStack />
      </section>

      {/* presets */}
      <section ref={presetsRef} className="scroll-mt-6 border-y border-line bg-white">
        <div className="mx-auto max-w-[1240px] px-5 py-14 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[28px] font-semibold tracking-tight sm:text-[34px]">What kind of activity was it?</h2>
              <p className="mt-2 max-w-[60ch] text-ink-2">Each type starts with the right sections and tables switched on. Every type can still use every part of the template.</p>
            </div>
          </div>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PRESETS.map((p, i) => (
              <motion.li key={p.id} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ delay: i * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
                <button onClick={() => start(p.id)} className="group flex h-full w-full flex-col gap-4 rounded-2xl border border-line bg-[#fbfbfe] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo hover:bg-white hover:shadow-[0_18px_40px_-22px_rgb(43_49_146/0.55)]">
                  <span className={cx('grid size-11 place-items-center rounded-xl transition-colors', p.id === 'blank' ? 'bg-desk text-ink-2' : 'bg-indigo-soft text-indigo group-hover:bg-indigo group-hover:text-white')}>{PRESET_ICON[p.id]}</span>
                  <span>
                    <span className="block font-display text-lg font-semibold tracking-tight">{p.name}</span>
                    <span className="mt-1 block text-sm text-ink-2">{p.blurb}</span>
                  </span>
                  <span className="mt-auto flex items-center justify-between font-mono text-[11px] text-ink-3">
                    {p.sections}
                    <ArrowRight className="size-4 text-indigo opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
                  </span>
                </button>
              </motion.li>
            ))}
          </ul>
        </div>
      </section>

      {/* reports */}
      <section className="mx-auto max-w-[1240px] px-5 py-14 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-[28px] font-semibold tracking-tight sm:text-[34px]">Your reports</h2>
            <p className="mt-2 text-ink-2">{Object.keys(reports).length ? `${Object.keys(reports).length} in this browser.` : 'Reports you start are kept in this browser.'}</p>
          </div>
          {Object.keys(reports).length > 0 && (
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <label className="relative flex-1 sm:w-72 sm:flex-none">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
                <input className="field pl-9" placeholder="Search title, theme, speaker" aria-label="Search reports" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
              <Select className="w-44" label="Filter by quarter" value={quarter} onChange={setQuarter} options={[{ value: 'all', label: 'All quarters' }, ...QUARTERS.map((x) => ({ value: x.value, label: x.label }))]} />
            </div>
          )}
        </div>
        {loaded && list.length === 0 && (
          <div className="mt-8 flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-line-2 px-6 py-14 text-center">
            <Lightbulb className="size-7 text-saffron" />
            <p className="font-display text-xl font-semibold">{Object.keys(reports).length ? 'No report matches the search.' : 'No reports yet.'}</p>
            <p className="max-w-md text-sm text-ink-2">{Object.keys(reports).length ? 'Try another word or quarter.' : 'Pick the kind of activity above to start one, or open a draft file a teammate sent you.'}</p>
          </div>
        )}
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence initial={false}>
            {list.map((r) => <ReportCard key={r.id} r={r} />)}
          </AnimatePresence>
        </ul>
      </section>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-2 px-5 py-8 text-xs text-ink-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>Institution’s Innovation Council · Amrita Vishwa Vidyapeetham, Coimbatore</p>
          <p>Everything you type stays in this browser. Use Download → Draft file to move a report to another computer.</p>
        </div>
      </footer>

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} onWipe={Object.keys(reports).length ? wipe : undefined} />
    </div>
  );
}
