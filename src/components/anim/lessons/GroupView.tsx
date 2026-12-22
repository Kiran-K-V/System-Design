import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { endOf, JUMP_MS, lag, moving, NAMES, stalled, TIMEOUT_MS, type Consumer, type Partition, type World } from './groupSim.ts';

interface Layout {
  width: number;
  height: number;
  /** Consumer cards: left edge of the first, step, size. */
  card: { x: number; step: number; w: number; h: number; perRow: number; chip: number; gap: number; row: number };
  /** Left edge and width of one record cell, and how many fit. */
  left: number;
  cw: number;
  cells: number;
  /** Top of the first lane. */
  lanes: number;
}
const WIDE: Layout = { width: 720, height: 572, card: { x: 12, step: 236, w: 224, h: 88, perRow: 6, chip: 30, gap: 5, row: 42 }, left: 54, cw: 25, cells: 23, lanes: 176 };
const NARROW: Layout = { width: 380, height: 640, card: { x: 6, step: 125, w: 118, h: 102, perRow: 3, chip: 32, gap: 4, row: 39 }, left: 34, cw: 24, cells: 12, lanes: 190 };

const STRIP = 30;
const CARD_TOP = 58;
const LANE_H = 62;
const CELL_H = 24;
/** Short, so a record has nearly landed before its consumer can finish it. */
const SLIDE_MS = 120;
const STEP_MS = 180;
const BEAT_MS = 220;

const ease = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--bg))`;

const cardX = (g: Layout, id: number) => g.card.x + id * g.card.step;
/** Where the chip of a partition sits on a consumer card. */
function chipAt(g: Layout, id: number, index: number): [number, number] {
  const { perRow, chip, gap, w } = g.card;
  const row = Math.floor(index / perRow);
  const width = perRow * chip + (perRow - 1) * gap;
  return [cardX(g, id) + (w - width) / 2 + (index % perRow) * (chip + gap) + chip / 2, CARD_TOP + g.card.row + row * 24];
}
const holder = (p: Partition) => p.move?.to ?? p.owner;
/** Position of a partition among the chips of a consumer. */
const slotOf = (w: World, id: number, p: Partition) => w.parts.filter((x) => x.id < p.id && holder(x) === id).length;
/** The same for the card a moving chip leaves. */
const fromSlotOf = (w: World, id: number, p: Partition) => w.parts.filter((x) => x.id < p.id && (x.move ? x.move.from : x.owner) === id).length;

function Chip({ g, w, p }: { g: Layout; w: World; p: Partition }) {
  const to = holder(p);
  const park: [number, number] = [g.width / 2 + (p.id - 2.5) * (g.card.chip + g.card.gap), CARD_TOP - 13];
  let [x, y] = to === null ? park : chipAt(g, to, slotOf(w, to, p));
  if (p.move) {
    const { from, start, at } = p.move;
    const [x0, y0] = from === null ? park : chipAt(g, from, fromSlotOf(w, from, p));
    const k = ease((w.t - start) / (at - start));
    if (from === null) {
      // Along the gap above the cards first, then down.
      x = mix(x0, x, ease(k * 2));
      y = mix(y0, y, ease(k * 2 - 1));
    } else {
      x = mix(x0, x, k);
      // It dips through the empty lower half of the cards, clear of names and other chips.
      y = mix(y0, y, k) + Math.sin(Math.PI * k) * 30;
    }
  }
  const dead = !p.move && to !== null && !w.consumers[to].alive;
  const color = p.move || p.pending !== null || to === null ? 'var(--warn)' : dead ? 'var(--bad)' : 'var(--accent)';
  return (
    <g>
      <rect x={x - g.card.chip / 2} y={y - 11} width={g.card.chip} height={22} rx={6} fill={tint(color, p.move ? 35 : 15)} stroke={color} strokeWidth={p.move ? 2.2 : 1.4} strokeDasharray={dead ? '4 3' : undefined} />
      <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="middle" fontSize={14} fill="var(--fg)" style={{ fontFamily: 'var(--font-mono)' }}>
        P{p.id}
      </text>
    </g>
  );
}

function Card({ g, w, c }: { g: Layout; w: World; c: Consumer }) {
  const { w: cw, h } = g.card;
  const x = cardX(g, c.id);
  const mid = x + cw / 2;
  const narrow = g === NARROW;
  const silent = !c.alive && c.member;
  const beat = (w.t - c.lastBeat) / BEAT_MS;
  const quiet = Math.min(TIMEOUT_MS, w.t - c.lastBeat);
  const status = !c.alive ? 'crashed' : c.job ? 'reading' : 'waiting';
  const foot = CARD_TOP + h - 14;
  return (
    <g>
      {c.alive && (
        <>
          <line x1={mid} x2={mid} y1={STRIP + 4} y2={CARD_TOP} stroke="var(--border)" strokeDasharray="3 4" />
          {c.lastBeat > 0 && beat < 1 && <circle cx={mid} cy={mix(CARD_TOP, STRIP + 4, beat).toFixed(1)} r={4} fill="var(--ok)" />}
        </>
      )}
      <SketchBox cx={mid} cy={CARD_TOP + h / 2} w={cw} h={h} r={8} seed={seedOf(`group-card-${c.id}`)} stroke={c.alive ? 'var(--fg)' : 'var(--bad)'} dashed={!c.alive} />
      <HandText x={x + 10} y={CARD_TOP + 17} size={18} anchor="start">
        {NAMES[c.id]}
      </HandText>
      <HandText x={x + cw - 10} y={CARD_TOP + 17} size={14} anchor="end" color={c.alive ? 'var(--muted)' : 'var(--bad)'}>
        {c.alive ? status : `✕ ${status}`}
      </HandText>
      {silent ? (
        <g>
          <HandText x={x + 10} y={narrow ? foot - 5 : foot} size={14} anchor="start" color="var(--bad)">
            {`silent ${(quiet / 1000).toFixed(1)} s`}
          </HandText>
          {/* Time left before the coordinator declares it dead. */}
          <rect x={narrow ? x + 10 : x + 112} y={narrow ? foot + 5 : foot - 4} width={narrow ? cw - 20 : cw - 124} height={6} rx={3} fill="none" stroke="var(--bad)" />
          <rect x={narrow ? x + 10 : x + 112} y={narrow ? foot + 5 : foot - 4} width={(narrow ? cw - 20 : cw - 124) * (quiet / TIMEOUT_MS)} height={6} rx={3} fill="var(--bad)" />
        </g>
      ) : (
        !c.member &&
        !w.parts.some((p) => p.move?.from === c.id) && (
          <HandText x={mid} y={narrow ? CARD_TOP + 58 : CARD_TOP + 52} size={14} color="var(--muted)">
            {narrow ? 'not in group' : 'no longer in the group'}
          </HandText>
        )
      )}
    </g>
  );
}

/** Offset at the left edge of the logs. All partitions share it, so offsets line up. */
function scroll(g: Layout, w: World) {
  const edge = Math.max(...w.parts.map((p) => endOf(p) - 1 + ease((w.t - p.lastAt) / SLIDE_MS)));
  // One free slot on the right for a reader that has caught up.
  return Math.max(0, edge + 2 - g.cells);
}

/** A filled mark for a record that was processed twice. */
function Twice({ x, y, width }: { x: number; y: number; width: number }) {
  return (
    <g>
      <rect x={x - width / 2} y={y} width={width} height={15} rx={5} fill={tint('var(--warn)', 45)} stroke="var(--warn)" strokeWidth={1.6} />
      <text x={x} y={y + 8} textAnchor="middle" dominantBaseline="middle" fontSize={14} fontWeight={700} fill="var(--fg)" style={{ fontFamily: 'var(--font-mono)' }}>
        2×
      </text>
    </g>
  );
}

/** The tint that keeps the eye on the partitions of a crashed consumer. */
const focusColor = (w: World, p: Partition) => (stalled(w, p) && !p.move ? 'var(--bad)' : p.hurt ? 'var(--warn)' : null);

function Lane({ g, w, p, start, faded }: { g: Layout; w: World; p: Partition; start: number; faded: boolean }) {
  const top = g.lanes + p.id * LANE_H;
  const cellTop = top + 20;
  const right = g.left + g.cells * g.cw;
  const at = (offset: number) => g.left + (offset - start) * g.cw;
  const owner = p.owner === null ? null : w.consumers[p.owner];
  const dead = !!owner && !owner.alive;
  const job = owner?.job?.part === p.id ? owner.job : null;
  const behind = lag(p);

  const mark = at(mix(p.prevCommitted, p.committed, ease((w.t - p.committedAt) / 300)));
  const head = Math.max(g.left, at(mix(p.prevPos, p.pos, ease((w.t - p.movedAt) / (p.pos < p.prevPos ? JUMP_MS : STEP_MS)))));

  const stuck = dead || p.owner === null;
  const label = p.move ? `→ ${NAMES[p.move.to]}` : owner ? `${NAMES[owner.id]}${dead ? ' ✕' : ''}` : null;
  const labelColor = p.move || p.pending !== null ? 'var(--warn)' : dead ? 'var(--bad)' : 'var(--accent)';
  const pill = dead || p.move ? 42 : 28;
  const state = p.move ? 'moving' : stuck ? (g === NARROW ? 'paused' : 'no reader') : null;
  const focus = focusColor(w, p);
  // Cells from the reader onward that were already processed once. They sit side by side.
  const againCount = p.recs.filter((r, i) => p.base + i >= p.pos && r.runs > 0).length;

  return (
    <g opacity={faded ? 0.55 : 1}>
      {focus && <rect x={2} y={top} width={g.width - 4} height={LANE_H - 1} rx={8} fill={tint(focus, 11)} />}
      <HandText x={8} y={cellTop + CELL_H / 2} size={16} anchor="start">
        {`P${p.id}`}
      </HandText>
      {p.recs.map((r, i) => {
        const offset = p.base + i;
        if (offset < start - 0.4) return null;
        const slot = at(offset);
        const fresh = i === p.recs.length - 1 ? ease((w.t - p.lastAt) / SLIDE_MS) : 1;
        // A new record slides in from the right, one cell at most, so it never looks detached from its log.
        const x = slot + (1 - fresh) * Math.min(g.cw, right - g.cw - slot);
        const committed = offset < p.committed;
        const done = !committed && offset < p.pos;
        const again = offset >= p.pos && r.runs > 0;
        const reading = !!job && offset === p.pos;
        const twice = r.runs > 1;
        const stroke = reading ? 'var(--accent)' : committed ? 'var(--ok)' : done || again ? 'var(--warn)' : 'var(--muted)';
        const fill = committed ? tint('var(--ok)', 30) : done ? tint('var(--warn)', 28) : 'var(--bg)';
        return (
          <g key={offset} opacity={0.3 + 0.7 * fresh}>
            <rect x={x + 1.5} y={cellTop} width={g.cw - 3} height={CELL_H} rx={4} fill={fill} stroke={stroke} strokeWidth={reading ? 2.4 : 1.3} strokeDasharray={done || again ? '3 2.5' : undefined} />
            {reading && <rect x={x + 3} y={cellTop + CELL_H - 5} width={(g.cw - 6) * Math.min(1, (w.t - job.from) / (job.at - job.from))} height={3} fill="var(--accent)" />}
            <text x={x + g.cw / 2} y={cellTop + CELL_H / 2} textAnchor="middle" dominantBaseline="middle" fontSize={14} fill="var(--fg)" style={{ fontFamily: 'var(--font-mono)' }}>
              {r.key}
            </text>
            {twice && (
              <>
                {/* A second border, which stays after the commit. */}
                <rect x={x + 4} y={cellTop + 2.5} width={g.cw - 8} height={CELL_H - 5} rx={2} fill="none" stroke="var(--warn)" strokeWidth={1.6} />
                <rect x={x + 1.5} y={cellTop} width={g.cw - 3} height={CELL_H} rx={4} fill="none" stroke="var(--warn)" strokeWidth={2.2} />
                <Twice x={x + g.cw / 2} y={cellTop + CELL_H + 2} width={g.cw - 2} />
              </>
            )}
          </g>
        );
      })}
      {againCount > 0 && (
        <g>
          <path d={`M${at(p.pos) + 3} ${cellTop + CELL_H + 1.5} v2 h${againCount * g.cw - 6} v-2`} fill="none" stroke="var(--warn)" strokeWidth={1.6} />
          <HandText x={at(p.pos) + 3} y={cellTop + CELL_H + 11} size={14} anchor="start" color="var(--warn)">
            again
          </HandText>
        </g>
      )}
      {/* The bookmark stands between the last committed record and the next one. It ends above the marks under the cells. */}
      <g transform={`translate(${Math.max(g.left, mark).toFixed(1)} 0)`}>
        <line y1={cellTop - 3} y2={cellTop + CELL_H + 1} stroke="var(--ok)" strokeWidth={3.5} strokeLinecap="round" strokeDasharray={mark < g.left - 1 ? '4 5' : undefined} />
      </g>
      {label && (
        <g transform={`translate(${(head + g.cw / 2).toFixed(1)} ${top + 9.5})`}>
          <rect x={-pill / 2} y={-8} width={pill} height={17} rx={8} fill={tint(labelColor, 18)} stroke={labelColor} strokeWidth={1.4} strokeDasharray={dead ? '3 2' : undefined} />
          <text y={1} textAnchor="middle" dominantBaseline="middle" fontSize={14} fill="var(--fg)" style={{ fontFamily: 'var(--font-hand)' }}>
            {label}
          </text>
        </g>
      )}
      <HandText x={g.width - 8} y={state ? cellTop + 4 : cellTop + CELL_H / 2} size={14} anchor="end" color={behind > 2 ? (stuck ? 'var(--bad)' : 'var(--warn)') : 'var(--muted)'}>
        {`lag ${behind}`}
      </HandText>
      {state && (
        <HandText x={g.width - 8} y={cellTop + 24} size={14} anchor="end" color={p.move ? 'var(--warn)' : 'var(--bad)'}>
          {state}
        </HandText>
      )}
    </g>
  );
}

const KEYS = [
  { label: 'committed', fill: tint('var(--ok)', 30), stroke: 'var(--ok)' },
  { label: 'done, not committed', fill: tint('var(--warn)', 28), stroke: 'var(--warn)', dash: '3 2.5' },
  { label: 'not read yet', fill: 'var(--bg)', stroke: 'var(--muted)' },
  { label: 'bookmark', mark: true },
  { label: 'ran twice', twice: true },
];

function Key({ g }: { g: Layout }) {
  const at = g === WIDE ? [[20, 0], [144, 0], [320, 0], [458, 0], [582, 0]] : [[30, 0], [200, 0], [30, 24], [200, 24], [30, 48]];
  const y = g.lanes + 6 * LANE_H + 12;
  return (
    <g>
      {KEYS.map((k, i) => {
        const [x, dy] = at[i];
        return (
          <g key={k.label}>
            {k.twice ? (
              <Twice x={x + 9} y={y + dy - 7.5} width={22} />
            ) : k.mark ? (
              <line x1={x + 8} x2={x + 8} y1={y + dy - 9} y2={y + dy + 9} stroke="var(--ok)" strokeWidth={3} strokeLinecap="round" />
            ) : (
              <rect x={x} y={y + dy - 8} width={16} height={16} rx={4} fill={k.fill} stroke={k.stroke} strokeDasharray={k.dash} />
            )}
            <HandText x={x + 24} y={y + dy} size={14} anchor="start" color="var(--muted)">
              {k.label}
            </HandText>
          </g>
        );
      })}
    </g>
  );
}

/** Draws one moment of the group. It holds no state of its own. */
export default function GroupView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const start = scroll(g, w);
  const silent = w.consumers.filter((c) => !c.alive && c.member);
  const moved = moving(w);
  const focused = w.parts.some((p) => focusColor(w, p));
  const news = moved.length
    ? `rebalancing ${moved.map((p) => `P${p.id}`).join(', ')}`
    : silent.length
      ? `no heartbeat from ${silent.map((c) => NAMES[c.id]).join(', ')}`
      : w.consumers.some((c) => c.member)
        ? 'listening for heartbeats'
        : 'the group is empty';
  const step = narrow ? 3 : 2;
  const first = Math.ceil(start / step) * step;
  const ticks = Array.from({ length: Math.ceil(g.cells / step) }, (_, i) => first + i * step).filter((o) => o < start + g.cells - 0.5 && (!narrow || o - start >= 1));
  return (
    <SketchSvg width={g.width} height={g.height} label="Three consumers above six partition logs. Each log shows records, the consumer that reads it, the committed offset and the lag.">
      <rect x={g.card.x} y={3} width={g.width - 2 * g.card.x} height={STRIP} rx={8} fill="var(--surface)" stroke={moved.length || silent.length ? 'var(--warn)' : 'var(--border)'} />
      <HandText x={g.width / 2} y={18} size={14} color={moved.length || silent.length ? 'var(--warn)' : 'var(--muted)'}>
        {`${narrow ? 'billing coordinator' : 'Coordinator (a broker) of group billing'}: ${news}`}
      </HandText>
      {w.consumers.map((c) => (
        <Card key={c.id} g={g} w={w} c={c} />
      ))}
      {w.parts.map((p) => (
        <Chip key={p.id} g={g} w={w} p={p} />
      ))}
      <HandText x={8} y={g.lanes - 12} size={14} anchor="start" color="var(--muted)">
        offset
      </HandText>
      {ticks.map((o) => (
        <HandText key={o} x={g.left + (o - start + 0.5) * g.cw} y={g.lanes - 12} size={14} color="var(--muted)">
          {String(o)}
        </HandText>
      ))}
      {w.parts.map((p) => (
        <Lane key={p.id} g={g} w={w} p={p} start={start} faded={focused && !focusColor(w, p)} />
      ))}
      <Key g={g} />
    </SketchSvg>
  );
}
