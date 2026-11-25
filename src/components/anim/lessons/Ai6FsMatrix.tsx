import { useState } from 'react';
import { CELLS, COLUMNS, ROWS, type Basis, type RowId, type Tone } from './Ai6FsMatrixData';

/** Clickable grid: one file operation by three kinds of backend. Cell text lives in Ai6FsMatrixData.ts. */
const TONE: Record<Tone, string> = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' };
const TONE_WORD: Record<Tone, string> = { ok: 'cheap and safe by itself', warn: 'costs more, or needs care', bad: 'no guarantee by itself' };
const BASIS: Record<Basis, string> = { doc: 'From a published doc', mixed: 'Published doc plus our reading', design: 'Our design reading' };

export default function Ai6FsMatrix() {
  const [sel, setSel] = useState<{ row: RowId; col: number }>({ row: 'rename', col: 1 });
  const cell = CELLS[sel.row][sel.col];
  const rowLabel = ROWS.find((r) => r.id === sel.row)?.label ?? '';

  return (
    <figure className="not-prose my-8 overflow-hidden rounded-2xl border border-line bg-surface/40" aria-label="The same file operation on three kinds of backend. Select a cell for details.">
      <div className="border-b border-line px-4 py-3">
        <p className="text-[15px] font-semibold">Same operation, three backends</p>
        <p className="mt-0.5 text-[13px] text-muted">Select a cell. Green is cheap and safe by itself. Amber costs more or needs care. Red has no guarantee by itself.</p>
      </div>

      <div className="bg-bg p-2 sm:p-4">
        <div className="grid gap-1.5" style={{ gridTemplateColumns: 'minmax(4.2rem, 0.9fr) repeat(3, minmax(0, 1fr))' }}>
          <div />
          {COLUMNS.map((c) => (
            <div key={c} className="px-1 pb-1 text-center text-[13px] font-semibold leading-tight">{c}</div>
          ))}
          {ROWS.map((r) => (
            <RowCells key={r.id} id={r.id} label={r.label} sel={sel} onPick={setSel} />
          ))}
        </div>
      </div>

      <div aria-live="polite" className="m-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-[0.95rem] leading-relaxed">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-block h-3 w-3 rounded-full" style={{ background: TONE[cell.tone] }} aria-hidden="true" />
          <span className="font-semibold">{rowLabel} on {COLUMNS[sel.col]}</span>
          <span className="text-[13px] text-muted">({TONE_WORD[cell.tone]})</span>
        </p>
        <p className="mt-2"><span className="font-semibold">The call. </span>{cell.call}</p>
        <p className="mt-2"><span className="font-semibold">Where it leaks. </span>{cell.leak}</p>
        <p className="mt-2 text-[13px] text-muted">
          {BASIS[cell.basis]}
          {cell.source ? `. Source: ${cell.source}.` : '.'}
        </p>
      </div>
    </figure>
  );
}

function RowCells({ id, label, sel, onPick }: { id: RowId; label: string; sel: { row: RowId; col: number }; onPick: (s: { row: RowId; col: number }) => void }) {
  return (
    <>
      <div className="flex items-center pr-1 text-[13px] leading-tight text-muted">{label}</div>
      {CELLS[id].map((c, col) => {
        const on = sel.row === id && sel.col === col;
        return (
          <button
            key={col}
            type="button"
            onClick={() => onPick({ row: id, col })}
            aria-pressed={on}
            aria-label={`${label}, ${COLUMNS[col]}: ${c.short}`}
            className={`min-h-[3.25rem] rounded-lg border px-1.5 py-1.5 text-center text-[13px] leading-tight transition-colors ${on ? 'ring-2 ring-accent' : 'hover:border-accent/60'}`}
            style={{ borderColor: TONE[c.tone], background: `color-mix(in srgb, ${TONE[c.tone]} 14%, var(--bg))` }}
          >
            {c.short}
          </button>
        );
      })}
    </>
  );
}
