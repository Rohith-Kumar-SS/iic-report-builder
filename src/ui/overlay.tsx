import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';
import { Button, cx } from './controls';

// ---------- toasts ----------
type ToastKind = 'ok' | 'info' | 'error';
interface ToastItem { id: number; kind: ToastKind; text: string }
const useToasts = create<{ items: ToastItem[]; push: (k: ToastKind, t: string) => void; drop: (id: number) => void }>((set) => ({
  items: [],
  push: (kind, text) => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items.slice(-3), { id, kind, text }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((i) => i.id !== id) })), kind === 'error' ? 7000 : 3800);
  },
  drop: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

export const toast = {
  ok: (t: string) => useToasts.getState().push('ok', t),
  info: (t: string) => useToasts.getState().push('info', t),
  error: (t: string) => useToasts.getState().push('error', t),
};

export function Toasts() {
  const { items, drop } = useToasts();
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-[80] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2">
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-auto flex items-start gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-pop"
          >
            {t.kind === 'ok' && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-saffron" />}
            {t.kind === 'info' && <Info className="mt-0.5 size-4 shrink-0 text-[#aab0ff]" />}
            {t.kind === 'error' && <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[#ff8fae]" />}
            <span className="flex-1 leading-snug">{t.text}</span>
            <button aria-label="Dismiss" onClick={() => drop(t.id)} className="text-white/50 hover:text-white">
              <X className="size-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ---------- dialog ----------
export function Dialog({
  open, onClose, title, children, footer, wide, side,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** slide in from the right as a drawer */
  side?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>('[data-autofocus], button, input, textarea')?.focus(), 60);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
            initial={side ? { x: 40, opacity: 0 } : { y: 18, opacity: 0, scale: 0.97 }}
            animate={side ? { x: 0, opacity: 1 } : { y: 0, opacity: 1, scale: 1 }}
            exit={side ? { x: 30, opacity: 0 } : { y: 12, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className={cx(
              'absolute flex flex-col bg-white shadow-pop',
              side
                ? 'inset-y-0 right-0 w-full max-w-[460px]'
                : cx('top-1/2 left-1/2 max-h-[88dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl', wide ? 'max-w-4xl' : 'max-w-lg'),
            )}
          >
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
              <button aria-label="Close" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-desk hover:text-ink">
                <X className="size-4.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- confirm ----------
interface ConfirmState {
  open: boolean;
  title: string;
  body: ReactNode;
  confirm: string;
  danger?: boolean;
  resolve?: (v: boolean) => void;
}
const useConfirm = create<ConfirmState>(() => ({ open: false, title: '', body: '', confirm: 'OK' }));

export function confirmDialog(o: { title: string; body: ReactNode; confirm: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => useConfirm.setState({ ...o, open: true, resolve }));
}

export function ConfirmHost() {
  const s = useConfirm();
  const close = (v: boolean) => {
    s.resolve?.(v);
    useConfirm.setState({ open: false, resolve: undefined });
  };
  return (
    <Dialog
      open={s.open}
      onClose={() => close(false)}
      title={s.title}
      footer={
        <>
          <Button onClick={() => close(false)}>Cancel</Button>
          <Button data-autofocus variant={s.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
            {s.confirm}
          </Button>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-ink-2">{s.body}</div>
    </Dialog>
  );
}

// ---------- menu ----------
export function Menu({
  open, onClose, children, align = 'right',
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: 'left' | 'right';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => ref.current && !ref.current.parentElement?.contains(e.target as Node) && onClose();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', h);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('pointerdown', h);
      document.removeEventListener('keydown', k);
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role="menu"
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className={cx('absolute top-full z-50 mt-2 w-72 origin-top rounded-2xl border border-line bg-white p-1.5 shadow-pop', align === 'right' ? 'right-0' : 'left-0')}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function MenuItem({
  icon, title, sub, onClick, disabled,
}: {
  icon: ReactNode;
  title: string;
  sub?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-indigo-soft disabled:opacity-40"
    >
      <span className="mt-0.5 text-indigo">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        {sub && <span className="block text-xs text-ink-3">{sub}</span>}
      </span>
    </button>
  );
}
