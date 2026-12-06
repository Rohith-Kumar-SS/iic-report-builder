import { X } from 'lucide-react';
import { useStore } from '../store/store';
import { Button, Field, Segmented, Toggle } from '../ui/controls';
import { Dialog } from '../ui/overlay';

export function SettingsDialog({ open, onClose, onWipe }: { open: boolean; onClose: () => void; onWipe?: () => void }) {
  const settings = useStore((s) => s.settings);
  const set = useStore((s) => s.setSettings);
  return (
    <Dialog open={open} onClose={onClose} title="Settings" footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="flex flex-col gap-6">
        <Field label="Spelling" hint="Used by the checks. Indian institutions usually follow British spelling (organised, programme).">
          <Segmented label="Spelling" value={settings.spelling} onChange={(v) => set((s) => { s.spelling = v; })} options={[{ value: 'en-GB', label: 'British' }, { value: 'en-US', label: 'American' }]} />
        </Field>
        <Field label="Page size" hint="The IIC 8.0 template uses US Letter.">
          <Segmented label="Page size" value={settings.pageSize} onChange={(v) => set((s) => { s.pageSize = v; })} options={[{ value: 'LETTER', label: 'Letter (template)' }, { value: 'A4', label: 'A4' }]} />
        </Field>
        <Toggle checked={settings.justify} onChange={(v) => set((s) => { s.justify = v; })} label="Justify paragraphs and points" description="Lines up text on both edges, as in the template’s objective." />
        <Toggle checked={settings.languageTool} onChange={(v) => set((s) => { s.languageTool = v; })} label="Online grammar check" description="Allows the “Check grammar” button to send report text to languagetool.org. The offline checks always run." />
        <Field label="Your dictionary" hint="Words the grammar check should accept. Add them from the grammar list with “Add to dictionary”.">
          {settings.dictionary.length ? (
            <div className="flex flex-wrap gap-1.5">
              {settings.dictionary.map((w) => (
                <span key={w} className="inline-flex items-center gap-1 rounded-full bg-indigo-soft py-1 pr-1 pl-2.5 text-xs font-semibold text-indigo">
                  {w}
                  <button aria-label={`Remove ${w}`} className="grid size-4 place-items-center rounded-full hover:bg-white" onClick={() => set((s) => { s.dictionary = s.dictionary.filter((x) => x !== w); })}><X className="size-3" /></button>
                </span>
              ))}
            </div>
          ) : <p className="text-sm text-ink-3">No words yet.</p>}
        </Field>
        {onWipe && (
          <div className="rounded-2xl border border-crimson/30 bg-crimson-soft/50 p-4">
            <p className="text-sm font-semibold text-crimson">Delete every report in this browser</p>
            <p className="mt-1 text-xs text-ink-2">Removes all drafts, photos and attachments stored here. Download draft files first if you need them.</p>
            <Button size="sm" variant="danger" className="mt-3" onClick={onWipe}>Delete all reports…</Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
