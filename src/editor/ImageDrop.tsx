import { AnimatePresence, motion } from 'motion/react';
import { ImagePlus, Loader2, MapPin, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { fileUrl } from '../store/files';
import { cx } from '../ui/controls';

export function useFileUrl(id: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!id) { setUrl(null); return; }
    fileUrl(id).then((u) => alive && setUrl(u));
    return () => { alive = false; };
  }, [id]);
  return url;
}

/** Drop zone for one picture. Accepts click, drag-and-drop and paste (Ctrl+V a screenshot). */
export function ImageDrop({
  imageId, onFile, onRemove, guide, aspect = '4 / 3', fit = 'cover', badge, accept = 'image/*', className,
}: {
  imageId: string | null;
  onFile: (f: File) => Promise<void>;
  onRemove: () => void;
  guide: string;
  aspect?: string;
  fit?: 'cover' | 'contain';
  badge?: React.ReactNode;
  accept?: string;
  className?: string;
}) {
  const url = useFileUrl(imageId);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const take = async (f: File | undefined | null) => {
    if (!f) return;
    setBusy(true);
    try { await onFile(f); } finally { setBusy(false); }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files?.[0]);
  };

  return (
    <div
      tabIndex={0}
      role="button"
      aria-label={url ? `${guide} – photo added. Press Enter to replace.` : `${guide} – add a picture`}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
      onPaste={(e) => {
        const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
        if (f) { e.preventDefault(); take(f); }
      }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onClick={() => !url && input.current?.click()}
      style={{ aspectRatio: aspect }}
      className={cx(
        'group relative isolate overflow-hidden rounded-xl border-2 transition-colors',
        url ? 'border-transparent bg-desk-2' : 'cursor-pointer border-dashed border-line-2 bg-[#fafbff] hover:border-indigo hover:bg-indigo-soft/40',
        over && 'border-indigo bg-indigo-soft/60',
        className,
      )}
    >
      <input ref={input} type="file" accept={accept} hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
      <AnimatePresence mode="wait">
        {url ? (
          <motion.img
            key={url}
            src={url}
            alt={guide}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className={cx('absolute inset-0 size-full', fit === 'cover' ? 'object-cover' : 'object-contain')}
          />
        ) : (
          <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            {busy ? <Loader2 className="size-6 animate-spin text-indigo" /> : <ImagePlus className="size-6 text-indigo/70" />}
            <span className="text-[13px] font-semibold text-ink-2">{guide}</span>
            <span className="text-[11px] text-ink-3">Click, drop, or paste a picture</span>
          </motion.div>
        )}
      </AnimatePresence>
      {url && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-ink/70 to-transparent p-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <div>{badge}</div>
          <div className="flex gap-1">
            <button type="button" onClick={(e) => { e.stopPropagation(); input.current?.click(); }} className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/95 px-2 text-xs font-semibold text-ink hover:bg-white">
              <RefreshCw className="size-3.5" /> Replace
            </button>
            <button type="button" aria-label="Remove picture" onClick={(e) => { e.stopPropagation(); onRemove(); }} className="grid size-7 place-items-center rounded-lg bg-white/95 text-crimson hover:bg-white">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>
      )}
      {busy && url && <div className="absolute inset-0 grid place-items-center bg-white/60"><Loader2 className="size-6 animate-spin text-indigo" /></div>}
    </div>
  );
}

export function GeoBadge({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-saffron px-2 py-0.5 text-[11px] font-bold text-ink">
      <MapPin className="size-3" /> Geotagged
    </span>
  );
}
