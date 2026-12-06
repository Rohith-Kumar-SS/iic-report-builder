import type { Draft } from 'immer';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, CircleDashed, Download, Eye, FileDown, FileJson, FileText, Loader2,
  PanelRightClose, PanelRightOpen, Printer, Redo2, Settings2, ShieldCheck, Undo2,
} from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { completenessIssues, sectionStates } from '../checks/completeness';
import { styleIssues } from '../checks/rules';
import { ChecksPanel } from '../editor/ChecksPanel';
import { PdfPreview } from '../editor/PdfPreview';
import { SECTION_FORMS, type Memory, type Up } from '../editor/sections';
import { SettingsDialog } from '../editor/SettingsDialog';
import { download, draftBlob } from '../export/draft';
import { buildDoc } from '../model/doc';
import { reportFileName } from '../model/format';
import { SECTIONS } from '../model/options';
import type { Report, SectionId } from '../model/types';
import { Sheet, type PickTarget } from '../preview/Sheet';
import { useStore } from '../store/store';
import { Button, IconButton, Kbd, cx } from '../ui/controls';
import { Menu, MenuItem, confirmDialog, toast } from '../ui/overlay';
import { navigate } from '../router';

type Target = SectionId | 'extras';
const ORDER: Target[] = [...SECTIONS.map((s) => s.id), 'extras'];

function useMemory(id: string): Memory {
  const reports = useStore((s) => s.reports);
  return useMemo(() => {
    const others = Object.values(reports).filter((r) => r.id !== id);
    const uniq = (a: string[]) => [...new Set(a.map((x) => x.trim()).filter(Boolean))].sort();
    return {
      venues: uniq(others.map((r) => r.session.venue)),
      names: uniq(others.flatMap((r) => [...r.team.map((m) => m.name), ...r.speakers.list.map((s) => s.name)])),
      details: uniq(others.flatMap((r) => r.team.map((m) => m.detail))),
      organisations: uniq(others.flatMap((r) => r.speakers.list.map((s) => s.organization))),
    };
  }, [reports, id]);
}

function StateIcon({ s }: { s: 'empty' | 'partial' | 'done' }) {
  if (s === 'done') return <span className="grid size-[18px] place-items-center rounded-full bg-ok text-white"><Check className="size-3" strokeWidth={3} /></span>;
  if (s === 'partial') return <span className="relative size-[18px] rounded-full border-2 border-saffron"><span className="absolute inset-[3px] rounded-full bg-[conic-gradient(var(--color-saffron)_0_50%,transparent_50%)]" /></span>;
  return <CircleDashed className="size-[18px] text-line-2" />;
}

/** The scaled live page on the right. */
function PagePanel({ r, active, onPick }: { r: Report; active: Target; onPick: (t: PickTarget) => void }) {
  const settings = useStore((s) => s.settings);
  const deferred = useDeferredValue(r);
  const blocks = useMemo(() => buildDoc(deferred, { mode: 'preview', justify: settings.justify }), [deferred, settings.justify]);
  const box = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [h, setH] = useState(1000);
  const a4 = settings.pageSize === 'A4';
  const pageW = a4 ? 793.7 : 816;

  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => {
      if (box.current) setScale(Math.min(1, (box.current.clientWidth - 48) / pageW));
      if (sheet.current) setH(sheet.current.offsetHeight);
    });
    if (box.current) ro.observe(box.current);
    if (sheet.current) ro.observe(sheet.current);
    return () => ro.disconnect();
  }, [pageW]);

  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-section="${active}"]`);
    const sc = box.current;
    if (!el || !sc) return;
    const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 70;
    sc.scrollTo({ top, behavior: 'smooth' });
  }, [active]);

  return (
    <div ref={box} className="desk-grid relative h-full overflow-y-auto overflow-x-hidden px-6 pt-5 pb-16">
      <div className="mx-auto" style={{ width: pageW * scale }}>
        <div className="mb-[-1px] flex items-end">
          <div className="relative flex max-w-full items-center gap-2 rounded-t-xl border border-b-0 border-line bg-white px-3 py-1.5 font-mono text-[11px] text-ink-2 shadow-[0_-2px_8px_-4px_rgb(23_26_61/0.1)]">
            <FileText className="size-3.5 shrink-0 text-crimson" />
            <span className="truncate">{reportFileName(r)}.pdf</span>
          </div>
        </div>
        <div style={{ height: h * scale }}>
          <div ref={sheet} className="print-root" style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: pageW }}>
            <Sheet blocks={blocks} active={active} onPick={onPick} justify={settings.justify} a4={a4} />
          </div>
        </div>
      </div>
      <p className="mx-auto mt-4 max-w-md text-center text-xs text-ink-3">Click any part of the page to edit it. Exact page breaks are shown in <span className="font-semibold">Preview PDF</span>.</p>
    </div>
  );
}

export function Editor({ id }: { id: string }) {
  const r = useStore((s) => s.reports[id]);
  const loaded = useStore((s) => s.loaded);
  const update = useStore((s) => s.update);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.canUndo(id));
  const canRedo = useStore((s) => s.canRedo(id));
  const saveState = useStore((s) => s.saveState);
  const settings = useStore((s) => s.settings);
  const memory = useMemory(id);

  const [active, setActive] = useState<Target>('session');
  const [dir, setDir] = useState(1);
  const [showPage, setShowPage] = useState(() => window.innerWidth >= 1280);
  const [checksOpen, setChecksOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const formScroll = useRef<HTMLDivElement>(null);

  const up: Up = useCallback((recipe: (d: Draft<Report>) => void) => update(id, recipe), [id, update]);

  const deferred = useDeferredValue(r);
  const missing = useMemo(() => (deferred ? completenessIssues(deferred) : []), [deferred]);
  const writing = useMemo(() => (deferred ? styleIssues(deferred, settings) : []), [deferred, settings]);
  const states = useMemo(() => (deferred ? sectionStates(deferred, missing) : null), [deferred, missing]);
  const done = states ? Object.values(states).filter((s) => s === 'done').length : 0;
  const pct = Math.round((done / SECTIONS.length) * 100);
  const required = missing.filter((m) => m.severity === 'error').length;

  const goTo = useCallback((t: Target) => {
    setDir(ORDER.indexOf(t) >= ORDER.indexOf(active) ? 1 : -1);
    setActive(t);
    formScroll.current?.scrollTo({ top: 0 });
  }, [active]);

  // keyboard: undo / redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(id); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, undo, redo]);

  const makePdf = useCallback(async () => {
    const { exportPdf } = await import('../export/pdf');
    return exportPdf(useStore.getState().reports[id], useStore.getState().settings);
  }, [id]);

  if (!r) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        {loaded ? (
          <div>
            <p className="font-display text-2xl font-semibold">This report is not in this browser.</p>
            <p className="mt-2 text-ink-2">It may have been deleted, or it was made on another computer. Open its draft file from the home page.</p>
            <Button className="mt-5" variant="primary" onClick={() => navigate('/')}>Go to your reports</Button>
          </div>
        ) : <Loader2 className="size-6 animate-spin text-indigo" />}
      </div>
    );
  }

  const confirmIfMissing = async () => {
    if (!required) return true;
    const first = missing.filter((m) => m.severity === 'error').slice(0, 4);
    return confirmDialog({
      title: `${required} required item${required === 1 ? ' is' : 's are'} still missing`,
      body: (
        <div>
          <ul className="mb-3 list-disc pl-5">{first.map((m) => <li key={m.id}><span className="font-semibold">{m.label}:</span> {m.message}</li>)}{required > first.length && <li>and {required - first.length} more</li>}</ul>
          Download anyway? Empty sections are left out of the file.
        </div>
      ),
      confirm: 'Download anyway',
    });
  };

  const run = async (kind: 'pdf' | 'docx' | 'draft') => {
    setMenu(false);
    if (kind !== 'draft' && !(await confirmIfMissing())) return;
    setBusy(kind);
    try {
      const name = reportFileName(r);
      if (kind === 'pdf') {
        const bytes = await makePdf();
        download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${name}.pdf`);
        toast.ok(`Downloaded ${name}.pdf`);
      } else if (kind === 'docx') {
        const { exportDocx } = await import('../export/docx');
        download(await exportDocx(r, settings), `${name}.docx`);
        toast.ok(`Downloaded ${name}.docx`);
      } else {
        const d = await draftBlob(r);
        download(d.blob, d.name);
        toast.ok('Draft file downloaded. Open it from the home page on any computer.');
      }
    } catch (e) {
      console.error(e);
      toast.error(`The ${kind === 'docx' ? 'Word file' : kind === 'pdf' ? 'PDF' : 'draft file'} could not be created: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const Form = SECTION_FORMS[active];
  const idx = ORDER.indexOf(active);
  const prev = ORDER[idx - 1];
  const next = ORDER[idx + 1];
  const label = (t: Target) => (t === 'extras' ? 'Additional sections' : SECTIONS.find((s) => s.id === t)!.short);
  const issueCount = missing.filter((m) => m.severity !== 'tip').length + writing.filter((w) => w.severity !== 'tip').length;

  return (
    <div className="flex h-dvh flex-col">
      {/* top bar */}
      <header className="relative z-30 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-white/90 px-3 backdrop-blur sm:px-4">
        <IconButton label="Back to your reports" onClick={() => navigate('/')} className="size-9"><ArrowLeft className="size-5" /></IconButton>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-semibold tracking-tight sm:text-base">{r.title.replace(/\*\*/g, '') || 'Untitled report'}</p>
          <p className="flex items-center gap-1.5 text-xs text-ink-3">
            {saveState === 'saving' ? <><Loader2 className="size-3 animate-spin" /> Saving…</> : saveState === 'error' ? <span className="text-crimson">Not saved – browser storage is full or blocked</span> : <><Check className="size-3 text-ok" /> Saved in this browser</>}
          </p>
        </div>
        <div className="hidden items-center sm:flex">
          <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => undo(id)}><Undo2 className="size-4" /></IconButton>
          <IconButton label="Redo (Ctrl+Y)" disabled={!canRedo} onClick={() => redo(id)}><Redo2 className="size-4" /></IconButton>
          <IconButton label="Settings" onClick={() => setSettingsOpen(true)}><Settings2 className="size-4" /></IconButton>
        </div>
        <Button variant="secondary" size="md" onClick={() => setChecksOpen(true)} icon={<ShieldCheck className="size-4 text-indigo" />} className="relative">
          <span className="hidden md:inline">Check</span>
          {issueCount > 0 && <span className="rounded-full bg-saffron px-1.5 font-mono text-[11px] leading-5 text-ink">{issueCount}</span>}
        </Button>
        <Button variant="secondary" className="max-lg:hidden" icon={<Eye className="size-4" />} onClick={() => setPdfOpen(true)}>Preview PDF</Button>
        <div className="relative">
          <Button variant="primary" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} icon={busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}>
            <span className="hidden sm:inline">{busy ? 'Preparing…' : 'Download'}</span>
            <ChevronDown className="size-3.5 opacity-70" />
          </Button>
          <Menu open={menu} onClose={() => setMenu(false)}>
            <MenuItem icon={<FileDown className="size-4" />} title="PDF" sub="Ready to upload, with the attendance annexure" onClick={() => run('pdf')} disabled={!!busy} />
            <MenuItem icon={<FileText className="size-4" />} title="Word document (.docx)" sub="Edit further in Word or Google Docs" onClick={() => run('docx')} disabled={!!busy} />
            <MenuItem icon={<Eye className="size-4" />} title="Preview the PDF first" sub="See exactly how the pages break" onClick={() => { setMenu(false); setPdfOpen(true); }} />
            <div className="my-1 border-t border-line" />
            <MenuItem icon={<FileJson className="size-4" />} title="Draft file" sub="Continue on another computer or share with a teammate" onClick={() => run('draft')} disabled={!!busy} />
            <MenuItem icon={<Printer className="size-4" />} title="Print" sub="Prints the page shown on the right" onClick={() => { setMenu(false); setShowPage(true); setTimeout(() => window.print(), 300); }} />
          </Menu>
        </div>
        <IconButton label={showPage ? 'Hide the page' : 'Show the page'} onClick={() => setShowPage((v) => !v)} className="size-9 max-md:hidden">
          {showPage ? <PanelRightClose className="size-5" /> : <PanelRightOpen className="size-5" />}
        </IconButton>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* outline */}
        <nav aria-label="Report sections" className="hidden w-[244px] shrink-0 flex-col border-r border-line bg-white lg:flex">
          <div className="border-b border-line px-4 py-4">
            <div className="flex items-center justify-between text-xs font-semibold text-ink-2">
              <span>{done} of {SECTIONS.length} sections complete</span>
              <span className="font-mono">{pct}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-desk">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo via-[#6a3fa0] to-saffron" animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
            </div>
          </div>
          <ol className="flex-1 overflow-y-auto p-2">
            {SECTIONS.map((s) => {
              const on = active === s.id;
              const off = (s.id === 'speakers' && !r.speakers.include) || (s.id === 'kpi' && !r.kpi.include);
              return (
                <li key={s.id}>
                  <button onClick={() => goTo(s.id)} aria-current={on ? 'step' : undefined} className={cx('relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] transition-colors', on ? 'text-indigo' : 'text-ink-2 hover:bg-desk hover:text-ink')}>
                    {on && <motion.span layoutId="outline-active" className="absolute inset-0 rounded-xl bg-indigo-soft" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                    <span className="relative">{states && <StateIcon s={states[s.id]} />}</span>
                    <span className={cx('relative flex-1 truncate font-medium', off && 'line-through decoration-ink-3/40 opacity-60')}>{s.short}</span>
                  </button>
                </li>
              );
            })}
            <li className="mt-2 border-t border-dashed border-line pt-2">
              <button onClick={() => goTo('extras')} className={cx('relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px]', active === 'extras' ? 'text-indigo' : 'text-ink-2 hover:bg-desk')}>
                {active === 'extras' && <motion.span layoutId="outline-active" className="absolute inset-0 rounded-xl bg-indigo-soft" />}
                <span className="relative grid size-[18px] place-items-center rounded-full border border-dashed border-line-2 font-mono text-[10px]">{r.extras.length || '+'}</span>
                <span className="relative font-medium">Additional sections</span>
              </button>
            </li>
          </ol>
          <div className="border-t border-line p-3 text-[11px] leading-relaxed text-ink-3">
            <Kbd>Enter</Kbd> new point · <Kbd>Ctrl</Kbd>+<Kbd>B</Kbd> bold · <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> undo
          </div>
        </nav>

        {/* form */}
        <main ref={formScroll} className="min-w-0 flex-1 overflow-y-auto">
          {/* compact outline for small screens */}
          <div className="sticky top-0 z-20 flex gap-1.5 overflow-x-auto border-b border-line bg-desk/95 px-3 py-2 backdrop-blur lg:hidden">
            {ORDER.map((t) => (
              <button key={t} onClick={() => goTo(t)} className={cx('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold', active === t ? 'bg-indigo text-white' : 'bg-white text-ink-2')}>
                {t !== 'extras' && states && <span className={cx('size-1.5 rounded-full', states[t] === 'done' ? 'bg-ok' : states[t] === 'partial' ? 'bg-saffron' : 'bg-line-2')} />}
                {label(t)}
              </button>
            ))}
          </div>
          <div className="mx-auto max-w-[780px] px-4 py-8 sm:px-8 sm:py-10">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div
                key={active}
                custom={dir}
                initial={{ opacity: 0, y: 14 * dir }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 * dir }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <Form r={r} up={up} memory={memory} />
              </motion.div>
            </AnimatePresence>
            <div className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-5">
              {prev ? <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => goTo(prev)}>{label(prev)}</Button> : <span />}
              {next ? (
                <Button variant="primary" onClick={() => goTo(next)}>Next: {label(next)} <ArrowRight className="size-4" /></Button>
              ) : (
                <Button variant="saffron" icon={<ShieldCheck className="size-4" />} onClick={() => setChecksOpen(true)}>Check the report</Button>
              )}
            </div>
          </div>
        </main>

        {/* live page */}
        <AnimatePresence initial={false}>
          {showPage && (
            <motion.aside
              aria-label="Live page preview"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 'min(46vw, 760px)', opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 32 }}
              className="hidden shrink-0 overflow-hidden border-l border-line md:block max-xl:fixed max-xl:inset-y-16 max-xl:right-0 max-xl:z-20 max-xl:shadow-pop"
            >
              <PagePanel r={r} active={active} onPick={goTo} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <ChecksPanel open={checksOpen} onClose={() => setChecksOpen(false)} r={r} up={up} missing={missing} writing={writing} onGo={goTo} />
      <PdfPreview
        open={pdfOpen}
        onClose={() => setPdfOpen(false)}
        make={makePdf}
        onDownload={(bytes) => { download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${reportFileName(r)}.pdf`); toast.ok(`Downloaded ${reportFileName(r)}.pdf`); }}
      />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
