import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import type { ClipboardEvent } from 'react';
import { uid, newTable } from '../model/factory';
import { IP_TYPES, TABLE_PRESETS } from '../model/options';
import type { TableData, TablePresetId } from '../model/types';
import { IconButton, Toggle, cx, useAutoGrow } from '../ui/controls';
import { confirmDialog } from '../ui/overlay';
import { Select } from '../ui/Select';

function Cell({ value, onChange, onPaste, label }: { value: string; onChange: (v: string) => void; onPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => void; label: string }) {
  const ref = useAutoGrow(value);
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onPaste={onPaste}
      className="block min-h-[38px] w-full resize-none overflow-hidden bg-transparent px-2.5 py-2 text-[13px] leading-snug outline-none focus:bg-saffron-soft/50"
    />
  );
}

export function TableEditor({
  value, onChange, onDelete, showTitle = true,
}: {
  value: TableData;
  onChange: (t: TableData) => void;
  onDelete?: () => void;
  showTitle?: boolean;
}) {
  const t = value;
  const filled = t.rows.some((r) => r.cells.some((c) => c.trim()));

  const setCell = (ri: number, ci: number, v: string) =>
    onChange({ ...t, rows: t.rows.map((r, i) => (i === ri ? { ...r, cells: r.cells.map((c, j) => (j === ci ? v : c)) } : r)) });

  const addRow = () => onChange({ ...t, rows: [...t.rows, { id: uid(), cells: t.columns.map(() => '') }] });
  const addCol = () =>
    onChange({ ...t, columns: [...t.columns, { id: uid(), label: `Column ${t.columns.length + 1}`, width: 1 }], rows: t.rows.map((r) => ({ ...r, cells: [...r.cells, ''] })) });
  const delCol = (ci: number) =>
    onChange({ ...t, columns: t.columns.filter((_, i) => i !== ci), rows: t.rows.map((r) => ({ ...r, cells: r.cells.filter((_, i) => i !== ci) })) });
  const move = (ri: number, dir: -1 | 1) => {
    const j = ri + dir;
    if (j < 0 || j >= t.rows.length) return;
    const rows = [...t.rows];
    [rows[ri], rows[j]] = [rows[j], rows[ri]];
    onChange({ ...t, rows });
  };

  const changePreset = async (p: string) => {
    if (filled && !(await confirmDialog({ title: 'Change the table type?', body: 'The columns change to the new type. Text already typed is kept where a column exists.', confirm: 'Change type' }))) return;
    const fresh = newTable(p as TablePresetId, Math.max(2, t.rows.length));
    fresh.rows = fresh.rows.map((r, i) => ({ ...r, cells: r.cells.map((_, ci) => t.rows[i]?.cells[ci] ?? '') }));
    onChange({ ...fresh, id: t.id });
  };

  // Paste a block copied from Excel or Word: tabs split columns, new lines split rows.
  const onPaste = (ri: number, ci: number) => (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
    if (!text.includes('\t') && !(text.includes('\n') && t.columns.length > 1 && /\n.*\S/.test(text) && text.split('\n').length > 2)) return;
    e.preventDefault();
    const grid = text.split('\n').map((l) => l.split('\t'));
    const rows = t.rows.map((r) => ({ ...r, cells: [...r.cells] }));
    grid.forEach((line, i) => {
      const target = ri + i;
      while (rows.length <= target) rows.push({ id: uid(), cells: t.columns.map(() => '') });
      line.forEach((v, j) => {
        if (ci + j < t.columns.length) rows[target].cells[ci + j] = v.trim();
      });
    });
    onChange({ ...t, rows });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        {showTitle && (
          <label className="flex min-w-48 flex-1 flex-col gap-1.5">
            <span className="text-[13px] font-semibold">Table title <span className="font-normal text-ink-3">(optional)</span></span>
            <input className="field" value={t.title} placeholder="e.g. Track Wise Winners" onChange={(e) => onChange({ ...t, title: e.target.value })} />
          </label>
        )}
        <div className="flex w-56 flex-col gap-1.5">
          <span className="text-[13px] font-semibold">Table type</span>
          <Select label="Table type" value={t.preset} onChange={changePreset} options={TABLE_PRESETS.map((p) => ({ value: p.id, label: p.name }))} />
        </div>
        {onDelete && (
          <IconButton label="Delete this table" onClick={onDelete} className="mb-1">
            <Trash2 className="size-4" />
          </IconButton>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <thead>
            <tr className="bg-sheet-grey/70">
              {t.numbered && <th className="w-12 border-b border-line px-2.5 py-2 text-xs font-semibold text-ink-2">S.No</th>}
              {t.columns.map((c, ci) => (
                <th key={c.id} className="group border-b border-l border-line p-0 first:border-l-0">
                  <div className="flex items-center">
                    <input
                      aria-label={`Column ${ci + 1} heading`}
                      value={c.label}
                      onChange={(e) => onChange({ ...t, columns: t.columns.map((x, i) => (i === ci ? { ...x, label: e.target.value } : x)) })}
                      className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs font-semibold text-ink outline-none focus:bg-white"
                    />
                    {t.columns.length > 1 && (
                      <IconButton label={`Delete column ${c.label}`} onClick={() => delCol(ci)} className="mr-1 size-6 opacity-0 group-hover:opacity-100 focus:opacity-100">
                        <X className="size-3.5" />
                      </IconButton>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-[72px] border-b border-line" />
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, ri) => (
              <motion.tr key={r.id} layout="position" className="group border-b border-line last:border-b-0">
                {t.numbered && <td className="px-2.5 py-2 align-top font-mono text-xs text-ink-3">{ri + 1}</td>}
                {t.columns.map((c, ci) => (
                  <td key={c.id} className={cx('border-l border-line align-top', !t.numbered && ci === 0 && 'border-l-0')}>
                    {/^type of ip$/i.test(c.label.trim()) ? (
                      <Select
                        label={`${c.label}, row ${ri + 1}`}
                        className="p-1 [&_.field]:border-transparent [&_.field]:py-1.5 [&_.field]:text-[13px]"
                        value={r.cells[ci] ?? ''}
                        onChange={(v) => setCell(ri, ci, v)}
                        options={IP_TYPES}
                        placeholder="Choose"
                      />
                    ) : (
                      <Cell label={`${c.label}, row ${ri + 1}`} value={r.cells[ci] ?? ''} onChange={(v) => setCell(ri, ci, v)} onPaste={onPaste(ri, ci)} />
                    )}
                  </td>
                ))}
                <td className="align-top">
                  <div className="flex items-center justify-end gap-0.5 p-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                    <IconButton label="Move row up" className="size-6" onClick={() => move(ri, -1)} disabled={ri === 0}><ArrowUp className="size-3.5" /></IconButton>
                    <IconButton label="Move row down" className="size-6" onClick={() => move(ri, 1)} disabled={ri === t.rows.length - 1}><ArrowDown className="size-3.5" /></IconButton>
                    <IconButton label={`Delete row ${ri + 1}`} className="size-6" onClick={() => onChange({ ...t, rows: t.rows.filter((x) => x.id !== r.id) })}><X className="size-3.5" /></IconButton>
                  </div>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1">
          <button type="button" onClick={addRow} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-indigo hover:bg-indigo-soft"><Plus className="size-4" /> Add row</button>
          <button type="button" onClick={addCol} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-ink-2 hover:bg-indigo-soft hover:text-indigo"><Plus className="size-4" /> Add column</button>
        </div>
        <Toggle checked={t.numbered} onChange={(v) => onChange({ ...t, numbered: v })} label="Number the rows (S.No)" />
      </div>
      <p className="-mt-1 text-xs text-ink-3">Tip: copy cells from Excel or Word and paste them into the first cell to fill many rows at once. Press Enter for a new line inside a cell; use **double stars** for bold.</p>
    </div>
  );
}
