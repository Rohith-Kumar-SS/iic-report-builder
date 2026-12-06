import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, BookPlus, Check, CircleAlert, Loader2, Sparkles, SpellCheck2, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { checkGrammar, GrammarError } from '../checks/languagetool';
import type { Issue } from '../checks/rules';
import { SECTIONS } from '../model/options';
import type { Report, SectionId } from '../model/types';
import { useStore } from '../store/store';
import { Button, cx } from '../ui/controls';
import { Dialog, toast } from '../ui/overlay';
import type { Up } from './sections';

type Tab = 'missing' | 'writing' | 'grammar';

const sectionName = (s: Issue['section']) => (s === 'extra' ? 'Additional sections' : SECTIONS.find((x) => x.id === s)?.short ?? s);

function Sev({ s }: { s: Issue['severity'] }) {
  return (
    <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', s === 'error' ? 'bg-crimson' : s === 'warn' ? 'bg-saffron' : 'bg-line-2')} aria-label={s === 'error' ? 'Required' : s === 'warn' ? 'Should fix' : 'Suggestion'} />
  );
}

function IssueRow({ i, onApply, onGo, onIgnore, onLearn }: { i: Issue; onApply?: (rep: string) => void; onGo: () => void; onIgnore?: () => void; onLearn?: () => void }) {
  return (
    <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20, height: 0, paddingTop: 0, paddingBottom: 0 }} transition={{ duration: 0.18 }} className="flex gap-3 border-b border-line py-3 last:border-0">
      <Sev s={i.severity} />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{i.label}</p>
        <p className="text-sm leading-snug text-ink">{i.message}</p>
        {i.context && (i.context.bad || i.context.before) && (
          <p className="mt-1.5 rounded-lg bg-desk px-2.5 py-1.5 font-mono text-[12px] leading-relaxed break-words text-ink-2">
            {i.context.before}
            <mark className="rounded bg-crimson-soft px-0.5 text-crimson line-through decoration-crimson/40">{i.context.bad || '␣'}</mark>
            {i.context.after}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {onApply && i.replacements?.slice(0, 3).map((rep) => (
            <button key={rep} onClick={() => onApply(rep)} className="inline-flex items-center gap-1 rounded-lg bg-ok-soft px-2 py-1 text-xs font-semibold text-ok hover:bg-ok hover:text-white">
              <Check className="size-3" /> {rep === '' ? 'Remove' : rep === ' ' ? 'Single space' : rep}
            </button>
          ))}
          <button onClick={onGo} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo hover:bg-indigo-soft">
            Go to {sectionName(i.section)} <ArrowRight className="size-3" />
          </button>
          {onLearn && <button onClick={onLearn} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink-2 hover:bg-desk"><BookPlus className="size-3" /> Add to dictionary</button>}
          {onIgnore && <button onClick={onIgnore} className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-desk">Ignore</button>}
        </div>
      </div>
    </motion.li>
  );
}

export function ChecksPanel({
  open, onClose, r, up, missing, writing, onGo,
}: {
  open: boolean;
  onClose: () => void;
  r: Report;
  up: Up;
  missing: Issue[];
  writing: Issue[];
  onGo: (s: SectionId | 'extras') => void;
}) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [tab, setTab] = useState<Tab>('missing');
  const [grammar, setGrammar] = useState<Issue[] | null>(null);
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const go = (i: Issue) => {
    onGo(i.section === 'extra' ? 'extras' : i.section);
    onClose();
  };
  const apply = (i: Issue, rep: string) => {
    if (!i.apply) return;
    up((d) => i.apply!(d, rep));
    if (i.source === 'grammar') setGrammar((g) => g?.filter((x) => x.id !== i.id) ?? null);
  };
  const fixAll = () => {
    const fixable = writing.filter((i) => i.apply && i.replacements?.length);
    // apply from the end of each field so earlier offsets stay valid
    up((d) => { [...fixable].reverse().forEach((i) => i.apply!(d, i.replacements![0])); });
    toast.ok(`Fixed ${fixable.length} writing issue${fixable.length === 1 ? '' : 's'}.`);
  };
  const runGrammar = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await checkGrammar(r, settings);
      setGrammar(res);
      setIgnored(new Set());
      if (!res.length) toast.ok('LanguageTool found no grammar or spelling problems.');
    } catch (e) {
      setErr(e instanceof GrammarError ? e.message : 'The grammar check failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const shownGrammar = useMemo(() => (grammar ?? []).filter((g) => !ignored.has(g.id)), [grammar, ignored]);
  const required = missing.filter((m) => m.severity === 'error').length;
  const tabs: { id: Tab; label: string; n: number | null }[] = [
    { id: 'missing', label: 'Missing', n: missing.length },
    { id: 'writing', label: 'Writing', n: writing.length },
    { id: 'grammar', label: 'Grammar', n: grammar ? shownGrammar.length : null },
  ];

  return (
    <Dialog open={open} onClose={onClose} side title="Check the report">
      <div className="-mt-1 mb-4 flex rounded-xl bg-desk p-1" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cx('relative flex-1 rounded-lg py-1.5 text-[13px] font-semibold transition-colors', tab === t.id ? 'text-indigo' : 'text-ink-2 hover:text-ink')}>
            {tab === t.id && <motion.span layoutId="checks-tab" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{t.label}{t.n != null && <span className="ml-1.5 font-mono text-[11px] text-ink-3">{t.n}</span>}</span>
          </button>
        ))}
      </div>

      {tab === 'missing' && (
        <div>
          <p className="mb-2 text-sm text-ink-2">{missing.length === 0 ? 'Every section of the template is filled in.' : `${required} required item${required === 1 ? '' : 's'} and ${missing.length - required} more to look at before you submit.`}</p>
          {missing.length === 0 ? <Done text="Nothing missing." /> : (
            <ul><AnimatePresence initial={false}>{missing.map((i) => <IssueRow key={i.id} i={i} onGo={() => go(i)} />)}</AnimatePresence></ul>
          )}
        </div>
      )}

      {tab === 'writing' && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm text-ink-2">Spacing, capitals, punctuation, name style and the usual Amrita and IIC spellings. Checked as you type, offline.</p>
            {writing.some((i) => i.replacements?.length) && <Button size="sm" variant="primary" icon={<Wand2 className="size-3.5" />} onClick={fixAll}>Fix all</Button>}
          </div>
          {writing.length === 0 ? <Done text="No writing issues found." /> : (
            <ul><AnimatePresence initial={false}>{writing.map((i) => <IssueRow key={i.id} i={i} onApply={(rep) => apply(i, rep)} onGo={() => go(i)} />)}</AnimatePresence></ul>
          )}
        </div>
      )}

      {tab === 'grammar' && (
        <div className="flex flex-col gap-3">
          {!settings.languageTool ? (
            <div className="rounded-2xl border border-line bg-desk p-4 text-sm text-ink-2">
              The online grammar check is switched off in Settings.
              <Button size="sm" className="mt-3" onClick={() => setSettings((s) => { s.languageTool = true; })}>Switch it on</Button>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-line bg-[#fafbff] p-4">
                <p className="flex items-center gap-2 text-sm font-semibold"><SpellCheck2 className="size-4 text-indigo" /> Grammar and spelling by LanguageTool</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-3">Sends the text of this report to languagetool.org for checking ({settings.spelling === 'en-GB' ? 'British' : 'American'} English). Photos and files are not sent. Names in the report are not flagged.</p>
                <Button className="mt-3" variant="primary" size="sm" disabled={busy} icon={busy ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} onClick={runGrammar}>
                  {busy ? 'Checking…' : grammar ? 'Check again' : 'Check grammar'}
                </Button>
              </div>
              {err && <p className="flex items-start gap-2 rounded-xl bg-crimson-soft p-3 text-sm text-crimson"><CircleAlert className="mt-0.5 size-4 shrink-0" />{err}</p>}
              {grammar && (shownGrammar.length === 0 ? <Done text="No grammar or spelling problems left." /> : (
                <ul>
                  <AnimatePresence initial={false}>
                    {shownGrammar.map((i) => (
                      <IssueRow
                        key={i.id}
                        i={i}
                        onApply={(rep) => apply(i, rep)}
                        onGo={() => go(i)}
                        onIgnore={() => setIgnored((s) => new Set(s).add(i.id))}
                        onLearn={/^[\p{L}'’.-]+$/u.test(i.context?.bad ?? '') ? () => {
                          const w = i.context!.bad;
                          setSettings((s) => { if (!s.dictionary.includes(w)) s.dictionary.push(w); });
                          setGrammar((g) => g?.filter((x) => x.context?.bad !== w) ?? null);
                          toast.ok(`“${w}” added to your dictionary.`);
                        } : undefined}
                      />
                    ))}
                  </AnimatePresence>
                </ul>
              ))}
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}

function Done({ text }: { text: string }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-2 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-ok-soft text-ok"><Check className="size-6" /></span>
      <p className="text-sm font-semibold">{text}</p>
    </motion.div>
  );
}
