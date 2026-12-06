import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react';
import { GripVertical, IndentIncrease, IndentDecrease, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { newPoint } from '../model/factory';
import type { Point } from '../model/types';
import { IconButton, cx, useAutoGrow } from '../ui/controls';

const MARKER = /^\s*(?:[•\-–—*●▪◦►➢✓]|\(?\d{1,2}[.)]|[a-z][.)])\s+/i;

/** Splits pasted text (from Word, WhatsApp, a PDF) into separate points. */
export function splitPasted(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(MARKER, '').trim())
    .filter(Boolean);
}

function wrapBold(el: HTMLTextAreaElement, value: string, set: (v: string) => void) {
  const { selectionStart: a, selectionEnd: b } = el;
  if (a === b) return;
  const sel = value.slice(a, b);
  const next = sel.startsWith('**') && sel.endsWith('**') ? sel.slice(2, -2) : `**${sel}**`;
  set(value.slice(0, a) + next + value.slice(b));
  requestAnimationFrame(() => el.setSelectionRange(a, a + next.length));
}

function Row({
  p, index, total, levels, placeholder, onText, onKey, onPaste, onRemove, onLevel, register,
}: {
  p: Point;
  index: number;
  total: number;
  levels: boolean;
  placeholder: string;
  onText: (v: string) => void;
  onKey: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
  onRemove: () => void;
  onLevel: (l: 0 | 1) => void;
  register: (el: HTMLTextAreaElement | null) => void;
}) {
  const controls = useDragControls();
  const ref = useAutoGrow(p.text);
  return (
    <Reorder.Item
      value={p}
      dragListener={false}
      dragControls={controls}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginTop: 0 }}
      transition={{ duration: 0.18 }}
      className={cx('group relative flex items-start gap-1.5', p.level === 1 && 'pl-8')}
    >
      <button
        type="button"
        aria-label={`Drag point ${index + 1} to reorder`}
        onPointerDown={(e) => controls.start(e)}
        className="mt-2 cursor-grab touch-none text-line-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <span className={cx('mt-[11px] shrink-0 select-none', p.level === 1 ? 'font-mono text-[11px] text-ink-3' : 'size-1.5 rounded-full bg-indigo')} aria-hidden>
        {p.level === 1 ? '1.' : ''}
      </span>
      <textarea
        ref={(el) => {
          (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current = el;
          register(el);
        }}
        rows={1}
        spellCheck
        aria-label={`Point ${index + 1} of ${total}`}
        value={p.text}
        placeholder={placeholder}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
            e.preventDefault();
            wrapBold(e.currentTarget, p.text, onText);
            return;
          }
          onKey(e);
        }}
        onPaste={onPaste}
        className="field min-h-[40px] flex-1 py-2"
      />
      <div className="mt-1 flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        {levels && (
          <IconButton label={p.level ? 'Make it a main point' : 'Make it a numbered sub-point'} onClick={() => onLevel(p.level ? 0 : 1)}>
            {p.level ? <IndentDecrease className="size-4" /> : <IndentIncrease className="size-4" />}
          </IconButton>
        )}
        <IconButton label={`Delete point ${index + 1}`} onClick={onRemove}>
          <X className="size-4" />
        </IconButton>
      </div>
    </Reorder.Item>
  );
}

export function PointsEditor({
  value, onChange, placeholder = 'Type a point and press Enter for the next one', levels = false, addLabel = 'Add point',
}: {
  value: Point[];
  onChange: (next: Point[]) => void;
  placeholder?: string;
  levels?: boolean;
  addLabel?: string;
}) {
  const refs = useRef(new Map<string, HTMLTextAreaElement>());
  const [focusId, setFocusId] = useState<{ id: string; at: 'start' | 'end' } | null>(null);

  useEffect(() => {
    if (!focusId) return;
    const el = refs.current.get(focusId.id);
    if (el) {
      el.focus();
      const pos = focusId.at === 'end' ? el.value.length : 0;
      el.setSelectionRange(pos, pos);
    }
    setFocusId(null);
  }, [focusId, value]);

  const set = (id: string, patch: Partial<Point>) => onChange(value.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const insertAfter = (i: number, pts: Point[]) => onChange([...value.slice(0, i + 1), ...pts, ...value.slice(i + 1)]);

  const onKey = (i: number) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const p = value[i];
    const el = e.currentTarget;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const before = p.text.slice(0, el.selectionStart);
      const after = p.text.slice(el.selectionEnd);
      const np = newPoint(after.trimStart(), p.level);
      onChange([...value.slice(0, i), { ...p, text: before.trimEnd() }, np, ...value.slice(i + 1)]);
      setFocusId({ id: np.id, at: 'start' });
    } else if (e.key === 'Backspace' && el.selectionStart === 0 && el.selectionEnd === 0 && i > 0) {
      e.preventDefault();
      const prev = value[i - 1];
      onChange([...value.slice(0, i - 1), { ...prev, text: prev.text + (prev.text && p.text ? ' ' : '') + p.text }, ...value.slice(i + 1)]);
      setFocusId({ id: prev.id, at: 'end' });
    } else if (e.key === 'Tab' && levels) {
      e.preventDefault();
      set(p.id, { level: e.shiftKey ? 0 : 1 });
    } else if (e.key === 'ArrowUp' && el.selectionStart === 0 && i > 0) {
      e.preventDefault();
      setFocusId({ id: value[i - 1].id, at: 'end' });
    } else if (e.key === 'ArrowDown' && el.selectionStart === p.text.length && i < value.length - 1) {
      e.preventDefault();
      setFocusId({ id: value[i + 1].id, at: 'end' });
    }
  };

  const onPaste = (i: number) => (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text.includes('\n')) return;
    const lines = splitPasted(text);
    if (lines.length < 2) return;
    e.preventDefault();
    const p = value[i];
    const pts = lines.map((l) => newPoint(l, p.level));
    if (!p.text.trim()) onChange([...value.slice(0, i), ...pts, ...value.slice(i + 1)]);
    else insertAfter(i, pts);
    setFocusId({ id: pts[pts.length - 1].id, at: 'end' });
  };

  const add = () => {
    const np = newPoint();
    onChange([...value, np]);
    setFocusId({ id: np.id, at: 'end' });
  };

  return (
    <div className="flex flex-col gap-2">
      <Reorder.Group axis="y" values={value} onReorder={onChange} className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {value.map((p, i) => (
            <Row
              key={p.id}
              p={p}
              index={i}
              total={value.length}
              levels={levels}
              placeholder={i === 0 ? placeholder : ''}
              onText={(v) => set(p.id, { text: v })}
              onKey={onKey(i)}
              onPaste={onPaste(i)}
              onRemove={() => onChange(value.filter((x) => x.id !== p.id))}
              onLevel={(level) => set(p.id, { level })}
              register={(el) => (el ? refs.current.set(p.id, el) : refs.current.delete(p.id))}
            />
          ))}
        </AnimatePresence>
      </Reorder.Group>
      <motion.button
        type="button"
        onClick={add}
        whileTap={{ scale: 0.98 }}
        className="ml-6 inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-indigo hover:bg-indigo-soft"
      >
        <Plus className="size-4" /> {addLabel}
      </motion.button>
    </div>
  );
}
