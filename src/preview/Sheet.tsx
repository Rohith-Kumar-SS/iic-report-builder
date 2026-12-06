import { Fragment, memo, type ReactNode } from 'react';
import amritaLogo from '../assets/amrita-logo.png';
import iicLogo from '../assets/iic-logo.png';
import type { Block, Para } from '../model/doc';
import type { SectionId } from '../model/types';
import { useFileUrl } from '../editor/ImageDrop';
import { cx } from '../ui/controls';

function Runs({ p }: { p: Para }) {
  return (
    <>
      {p.map((r, i) => {
        let node: ReactNode = r.text;
        if (r.sup) node = <sup>{node}</sup>;
        if (r.bold) node = <strong>{node}</strong>;
        if (r.italic) node = <em>{node}</em>;
        if (r.link) node = <a href={r.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{node}</a>;
        return <Fragment key={i}>{node}</Fragment>;
      })}
    </>
  );
}

function Img({ id, className, alt }: { id: string; className?: string; alt: string }) {
  const url = useFileUrl(id);
  return url ? <img src={url} alt={alt} className={className} /> : <div className={cx(className, 'bg-[#f1f2f8]')} />;
}

function BlockView({ b, justify }: { b: Block; justify: boolean }) {
  switch (b.t) {
    case 'logos':
      return (
        <div className="flex items-center justify-between" style={{ padding: '0 0.3in 10pt 0.28in' }}>
          <img src={amritaLogo} alt="Amrita Vishwa Vidyapeetham, Coimbatore Campus" style={{ width: '4.3in' }} />
          <img src={iicLogo} alt="Institution’s Innovation Council" style={{ width: '1.78in' }} />
        </div>
      );
    case 'title':
      return <h1>{b.text}</h1>;
    case 'heading':
      return (
        <>
          {b.newPage && <div className="page-break" aria-hidden />}
          <h2>{b.text}</h2>
        </>
      );
    case 'subheading':
      return <h3 className={b.size === 'lg' ? 'lg' : ''}>{b.text}</h3>;
    case 'kv':
      return (
        <table>
          <colgroup><col style={{ width: '23%' }} /><col /></colgroup>
          <tbody>
            {b.rows.map((row, i) => (
              <tr key={i}>
                <td className="shade-label font-bold">{row.label}</td>
                <td><Runs p={row.value} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'table': {
      const sum = b.widths.reduce((a, c) => a + c, 0);
      return (
        <table>
          <colgroup>{b.widths.map((w, i) => <col key={i} style={{ width: `${(w / sum) * 100}%` }} />)}</colgroup>
          <thead>
            <tr>
              {b.head.map((h, i) => (
                <th key={i} className={b.headShade === 'head' ? 'shade-head' : 'shade-label'} style={{ textAlign: b.headAlign ?? 'center' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((c, ci) => (
                  <td key={ci} className={cx(b.big && 'big', b.firstColShade && ci === 0 && 'shade-label')} style={{ textAlign: b.align?.[ci] ?? 'left' }}><Runs p={c} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case 'para':
      return <p className={cx(b.align === 'justify' && 'j')} style={b.align === 'center' ? { textAlign: 'center' } : undefined}><Runs p={b.runs} /></p>;
    case 'list': {
      const out: ReactNode[] = [];
      let i = 0;
      while (i < b.items.length) {
        const it = b.items[i];
        if (it.level === 1) {
          const subs: ReactNode[] = [];
          while (i < b.items.length && b.items[i].level === 1) {
            subs.push(<li key={i}><Runs p={b.items[i].runs} /></li>);
            i++;
          }
          out.push(<li key={`ol${i}`} style={{ listStyle: 'none' }}><ol>{subs}</ol></li>);
          continue;
        }
        out.push(<li key={i} className={cx(justify && 'j')}><Runs p={it.runs} /></li>);
        i++;
      }
      return <ul>{out}</ul>;
    }
    case 'feedback':
      return (
        <div>
          {b.items.map((f, i) => (
            <div key={i} style={{ marginBottom: '5pt' }}>
              <p style={{ margin: '4pt 0 1pt', fontWeight: 700 }}><Runs p={f.head} /></p>
              <p className={cx(justify && 'j')}><Runs p={f.text} /></p>
            </div>
          ))}
        </div>
      );
    case 'photos':
      return (
        <div className="grid grid-cols-2" style={{ gap: '10pt 14pt', margin: '4pt 0 10pt' }}>
          {b.items.map((it) => (
            <figure key={it.imageId} style={{ margin: 0 }}>
              <Img id={it.imageId} alt={it.caption || 'Activity photograph'} className={cx('block w-full', b.crop ? 'aspect-[4/3] object-cover' : 'aspect-[4/3] object-contain')} />
              {b.captions && it.caption && <figcaption style={{ fontSize: '9.5pt', textAlign: 'center', marginTop: '3pt', color: '#333' }}>{it.caption}</figcaption>}
            </figure>
          ))}
        </div>
      );
    case 'figure':
      return (
        <div style={{ textAlign: 'center', margin: '4pt 0 16pt' }}>
          <Img id={b.imageId} alt={b.label} className="mx-auto block max-h-[6.6in] max-w-[86%] object-contain" />
          <p style={{ marginTop: '6pt' }}>{b.link ? <a href={b.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{b.label}</a> : b.label}</p>
        </div>
      );
    case 'attachments':
      return (
        <div className="flex flex-wrap gap-3" style={{ margin: '4pt 0' }}>
          {b.items.map((a) => (
            <div key={a.id} className="flex h-[1.4in] w-[1.1in] flex-col items-center justify-center border border-[#bbb] bg-[#fafafa] p-1 text-center" style={{ fontSize: '8pt' }}>
              {a.type === 'image' ? <Img id={a.fileId} alt={a.name} className="h-full w-full object-contain" /> : <><span style={{ fontSize: '18pt', color: '#a4123f' }}>PDF</span><span className="line-clamp-3 break-all">{a.name}</span><span>{a.pages} p.</span></>}
            </div>
          ))}
        </div>
      );
    case 'placeholder':
      return <div className="ph">{b.text}</div>;
  }
}

export type PickTarget = SectionId | 'extras';

export const Sheet = memo(function Sheet({
  blocks, active, onPick, justify, a4,
}: {
  blocks: Block[];
  active?: PickTarget;
  onPick?: (s: PickTarget) => void;
  justify: boolean;
  a4?: boolean;
}) {
  // group consecutive blocks of the same section so a section highlights as one piece
  const groups: { section: PickTarget; blocks: Block[] }[] = [];
  for (const b of blocks) {
    const sec: PickTarget = b.section.startsWith('extra:') ? 'extras' : (b.section as SectionId);
    const target = b.t === 'logos' ? ('session' as const) : sec;
    const last = groups[groups.length - 1];
    if (last && last.section === target && !(b.t === 'heading' && b.newPage)) last.blocks.push(b);
    else groups.push({ section: target, blocks: [b] });
  }
  return (
    <div className={cx('sheet', a4 && 'a4')}>
      {groups.map((g, i) => (
        <div
          key={i}
          data-section={g.section}
          data-active={active === g.section || undefined}
          onClick={() => onPick?.(g.section)}
        >
          {g.blocks.map((b, j) => <BlockView key={j} b={b} justify={justify} />)}
        </div>
      ))}
    </div>
  );
});
