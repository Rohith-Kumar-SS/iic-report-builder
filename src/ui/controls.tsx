import { motion } from 'motion/react';
import {
  forwardRef, useId, useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type TextareaHTMLAttributes,
} from 'react';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'saffron';

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; icon?: ReactNode }
>(function Button({ variant = 'secondary', size = 'md', icon, className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition-[background,color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:opacity-45 disabled:active:scale-100',
        size === 'sm' && 'h-8 rounded-lg px-2.5 text-[13px]',
        size === 'md' && 'h-10 rounded-xl px-3.5 text-sm',
        size === 'lg' && 'h-12 rounded-2xl px-5 text-[15px]',
        variant === 'primary' && 'bg-indigo text-white shadow-[0_6px_18px_-8px_rgb(43_49_146/0.8)] hover:bg-indigo-deep',
        variant === 'saffron' && 'bg-saffron text-ink shadow-[0_6px_18px_-8px_rgb(245_165_36/0.9)] hover:bg-[#f09a0c]',
        variant === 'secondary' && 'border border-line bg-white text-ink hover:border-line-2 hover:bg-[#fafbff]',
        variant === 'ghost' && 'text-ink-2 hover:bg-indigo-soft hover:text-indigo',
        variant === 'danger' && 'bg-crimson text-white hover:bg-[#8a0f35]',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
});

export function IconButton({
  label, children, className, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'inline-grid size-8 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-indigo-soft hover:text-indigo disabled:opacity-30 disabled:hover:bg-transparent',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Field({
  label, hint, counter, children, className, htmlFor, required,
}: {
  label: ReactNode;
  hint?: ReactNode;
  counter?: ReactNode;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
  required?: boolean;
}) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-[13px] font-semibold text-ink">
          {label}
          {required && <span className="ml-0.5 text-crimson" aria-hidden>*</span>}
        </label>
        {counter && <span className="font-mono text-[11px] text-ink-3">{counter}</span>}
      </div>
      {children}
      {hint && <p className="text-xs leading-relaxed text-ink-3">{hint}</p>}
    </div>
  );
}

export function useAutoGrow(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return ref;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }>(
  function TextArea({ className, value, ...rest }, outer) {
    const inner = useAutoGrow(value);
    return (
      <textarea
        ref={(el) => {
          (inner as React.MutableRefObject<HTMLTextAreaElement | null>).current = el;
          if (typeof outer === 'function') outer(el);
          else if (outer) outer.current = el;
        }}
        rows={2}
        spellCheck
        value={value}
        {...rest}
        className={cx('field', className)}
      />
    );
  },
);

export function Segmented<T extends string>({
  value, onChange, options, label, size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  size?: 'sm' | 'md';
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-desk p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative rounded-lg font-semibold transition-colors',
              size === 'md' ? 'h-8 px-3.5 text-[13px]' : 'h-7 px-2.5 text-xs',
              on ? 'text-indigo' : 'text-ink-2 hover:text-ink',
            )}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-lg bg-white shadow-[0_1px_3px_rgb(23_26_61/0.15)]"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked, onChange, label, description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-indigo' : 'bg-line-2')}
      >
        <motion.span
          className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow"
          animate={{ x: checked ? 16 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 35 }}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-ink">{label}</span>
        {description && <span className="block text-xs leading-relaxed text-ink-3">{description}</span>}
      </span>
    </label>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl border border-line bg-white p-4 sm:p-5', className)}>{children}</div>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line bg-desk px-1 font-mono text-[10px] text-ink-2">{children}</kbd>;
}
