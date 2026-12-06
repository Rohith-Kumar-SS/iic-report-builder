import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cx } from './controls';

export type Option = string | { value: string; label: string; hint?: string };
const norm = (o: Option) => (typeof o === 'string' ? { value: o, label: o, hint: undefined } : o);

function useOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOut();
    };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [active, onOut, ref]);
}

function Popover({ open, children, up }: { open: boolean; children: React.ReactNode; up: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: up ? 6 : -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: up ? 4 : -4, scale: 0.98 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className={cx(
            'absolute right-0 left-0 z-40 max-h-72 overflow-auto rounded-xl border border-line bg-white p-1 shadow-pop',
            up ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top',
          )}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Dropdown with a fixed list of choices. */
export function Select({
  value, onChange, options, placeholder = 'Choose…', id, label, invalid, className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  id?: string;
  label?: string;
  invalid?: boolean;
  className?: string;
}) {
  const opts = useMemo(() => options.map(norm), [options]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();
  useOutside(wrap, () => setOpen(false), open);
  const current = opts.find((o) => o.value === value);

  const openList = () => {
    const rect = wrap.current?.getBoundingClientRect();
    setUp(!!rect && window.innerHeight - rect.bottom < 300 && rect.top > 320);
    setActive(Math.max(0, opts.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      openList();
      return;
    }
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(opts.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (opts[active]) pick(opts[active].value); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) {
      const i = opts.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) setActive(i);
    }
  };

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open, listId]);

  return (
    <div ref={wrap} className={cx('relative', className)}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={label}
        aria-invalid={invalid || undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        className={cx('field flex items-center justify-between gap-2 text-left', !current && 'text-ink-3')}
      >
        <span className="truncate">{current ? current.label : placeholder}</span>
        <ChevronDown className={cx('size-4 shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} />
      </button>
      <Popover open={open} up={up}>
        <ul role="listbox" id={listId} aria-label={label}>
          {opts.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === value}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(o.value)}
              className={cx(
                'flex cursor-pointer items-start justify-between gap-3 rounded-lg px-2.5 py-2 text-sm',
                i === active ? 'bg-indigo-soft text-indigo' : 'text-ink',
              )}
            >
              <span className="min-w-0">
                <span className="block">{o.label}</span>
                {o.hint && <span className="block text-xs text-ink-3">{o.hint}</span>}
              </span>
              {o.value === value && <Check className="mt-0.5 size-4 shrink-0 text-indigo" />}
            </li>
          ))}
        </ul>
      </Popover>
    </div>
  );
}

/** Free text with suggestions (venue, programme, role, title). */
export function Combo({
  value, onChange, suggestions, placeholder, id, label, onBlur, invalid, className,
}: {
  value: string;
  onChange: (v: string) => void;
  suggestions: string[];
  placeholder?: string;
  id?: string;
  label?: string;
  onBlur?: () => void;
  invalid?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();
  useOutside(wrap, () => setOpen(false), open);
  const list = useMemo(() => {
    const q = value.trim().toLowerCase();
    const uniq = [...new Set(suggestions.filter(Boolean))];
    const hits = q ? uniq.filter((s) => s.toLowerCase().includes(q) && s.toLowerCase() !== q) : uniq;
    return hits.slice(0, 12);
  }, [suggestions, value]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(list.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
    else if (e.key === 'Enter' && open && active >= 0 && list[active]) { e.preventDefault(); onChange(list[active]); setOpen(false); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={wrap} className={cx('relative', className)}>
      <input
        id={id}
        role="combobox"
        aria-expanded={open && list.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={label}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        className="field"
        value={value}
        placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => onBlur?.()}
        onKeyDown={onKey}
      />
      <Popover open={open && list.length > 0} up={false}>
        <ul role="listbox" id={listId}>
          {list.map((s, i) => (
            <li
              key={s}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => { e.preventDefault(); onChange(s); setOpen(false); }}
              onPointerEnter={() => setActive(i)}
              className={cx('cursor-pointer rounded-lg px-2.5 py-2 text-sm', i === active ? 'bg-indigo-soft text-indigo' : 'text-ink')}
            >
              {s}
            </li>
          ))}
        </ul>
      </Popover>
    </div>
  );
}
