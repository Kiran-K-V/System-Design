import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { inTime, LOW_LIMIT, MARK_MS, NET_MS, QUEUE_LIMIT, queued, WINDOW_MS, working, type Call, type Lane, type World } from './shedSim.ts';

type P = readonly [number, number];

interface Layout {
  width: number;
  lane: number;
  /** Where calls of each priority appear. */
  from: { high: P; low: P };
  door: P;
  server: { x: number; y: number; w: number; h: number };
  /** Center of the place next in line. Places fill in columns, away from the worker. */
  head: P;
  place: number;
  rows: number;
  worker: P;
  out: P;
  /** The line that says what the scores count, then one place for each score. */
  score: { title: P; high: P; low: P };
}

const WIDE: Layout = {
  width: 720,
  lane: 222,
  from: { high: [24, 80], low: [24, 124] },
  door: [128, 102],
  server: { x: 142, y: 60, w: 526, h: 84 },
  head: [538, 102],
  place: 23,
  rows: 2,
  worker: [612, 102],
  out: [698, 102],
  score: { title: [16, 180], high: [268, 180], low: [500, 180] },
};
const NARROW: Layout = {
  width: 360,
  lane: 294,
  from: { high: [14, 106], low: [14, 150] },
  door: [46, 128],
  server: { x: 58, y: 72, w: 266, h: 112 },
  head: [228, 128],
  place: 22,
  rows: 4,
  worker: [286, 128],
  out: [344, 128],
  score: { title: [16, 220], high: [16, 244], low: [16, 270] },
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const placeAt = (g: Layout, i: number): P => [g.head[0] - Math.floor(i / g.rows) * g.place, g.head[1] + ((i % g.rows) - (g.rows - 1) / 2) * g.place];
const tone = (high: boolean) => (high ? 'var(--accent)' : 'var(--warn)');

/** Diamond: high priority. Circle: low priority. */
function Shape({ high, at: [x, y], color = tone(high), hollow = false }: { high: boolean; at: P; color?: string; hollow?: boolean }) {
  const paint = { fill: hollow ? 'var(--bg)' : color, stroke: color, strokeWidth: 1.8 };
  return high ? (
    <path d={`M${x.toFixed(1)} ${(y - 9).toFixed(1)} l9 9 l-9 9 l-9 -9 Z`} {...paint} />
  ) : (
    <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r={7} {...paint} />
  );
}

function Cross({ at: [x, y] }: { at: P }) {
  return <path d={`M${x - 5} ${y - 5} l10 10 m0 -10 l-10 10`} stroke="var(--bad)" strokeWidth={2.5} strokeLinecap="round" fill="none" />;
}

const Queued = ({ c, at }: { c: Call; at: P }) => <Shape high={c.high} at={at} color={c.gone ? 'var(--muted)' : tone(c.high)} hollow={c.gone} />;

function Score({ l, t, high, x, y }: { l: Lane; t: number; high: boolean; x: number; y: number }) {
  const { ok, all } = inTime(l, t, high);
  const share = all ? ok / all : 1;
  const color = !all ? 'var(--muted)' : share > 0.8 ? 'var(--ok)' : share <= 0.25 ? 'var(--bad)' : 'var(--warn)';
  return (
    <g>
      <Shape high={high} at={[x + 9, y]} />
      <HandText x={x + 26} y={y + 1} size={16} anchor="start" color={color}>
        {`${high ? 'high' : 'low'}: ${ok} of ${all} in time`}
      </HandText>
    </g>
  );
}

function LaneView({ g, l, t, id }: { g: Layout; l: Lane; t: number; id: number }) {
  const line = queued(l);
  const now = working(l);
  const full = line.length >= QUEUE_LIMIT;
  const marks = l.marks.filter((m) => m.t > t - MARK_MS);
  const { server } = g;
  const narrow = g === NARROW;
  // The mark in the queue where the server starts to refuse low-priority calls.
  const gate = placeAt(g, LOW_LIMIT - 1)[0] - g.place / 2;
  const rows = Math.min(g.rows, LOW_LIMIT);
  return (
    <g transform={`translate(0 ${id * g.lane})`}>
      <HandText x={12} y={18} size={18} anchor="start">
        {l.shed ? 'Refuse low priority early' : 'Accept until full'}
      </HandText>
      <HandText x={g.width - 12} y={narrow ? 46 : 18} size={16} anchor="end" color={l.overload ? 'var(--bad)' : 'var(--muted)'}>
        {l.overload ? 'overload' : 'normal load'}
      </HandText>
      <SketchBox cx={server.x + server.w / 2} cy={server.y + server.h / 2} w={server.w} h={server.h} seed={seedOf(`shed-server-${id}`)} />
      <HandText x={server.x + (narrow ? 8 : 14)} y={narrow ? 46 : server.y - 14} size={14} anchor="start" color={full ? 'var(--bad)' : 'var(--muted)'}>
        {full ? `queue full: ${line.length}` : `waiting: ${line.length}`}
      </HandText>
      {Array.from({ length: QUEUE_LIMIT }, (_, i) => {
        const [x, y] = placeAt(g, i);
        return <rect key={i} x={x - g.place / 2 + 2} y={y - g.place / 2 + 2} width={g.place - 4} height={g.place - 4} rx={3} fill="none" stroke="var(--border)" />;
      })}
      {l.shed && (
        <g>
          <line x1={gate} y1={g.head[1] - (rows * g.place) / 2 - (narrow ? 14 : 16)} x2={gate} y2={g.head[1] + (g.rows * g.place) / 2 + 2} stroke="var(--fg)" strokeWidth={2} strokeDasharray="5 4" />
          <HandText x={gate} y={server.y + server.h + 14} size={14}>
            low priority stops here
          </HandText>
        </g>
      )}
      <rect x={g.worker[0] - 30} y={g.worker[1] - 30} width={60} height={60} rx={8} fill="var(--surface)" stroke={now ? (now.gone ? 'var(--muted)' : 'var(--accent)') : 'var(--border)'} strokeWidth={2} />
      <HandText x={g.worker[0]} y={server.y + (narrow ? 14 : -14)} size={14} color="var(--muted)">
        worker
      </HandText>
      {now && (
        <g>
          <Queued c={now} at={[g.worker[0], g.worker[1] - 6]} />
          <rect x={g.worker[0] - 20} y={g.worker[1] + 12} width={40} height={7} rx={3.5} fill="none" stroke="var(--border)" />
          <rect x={g.worker[0] - 20} y={g.worker[1] + 12} width={(40 * clamp((t - now.from) / (now.at - now.from))).toFixed(1)} height={7} rx={3.5} fill={now.gone ? 'var(--muted)' : 'var(--accent)'} />
        </g>
      )}
      {line.map((c, i) => (
        <Queued key={c.id} c={c} at={placeAt(g, i)} />
      ))}
      {l.calls
        .filter((c) => c.phase === 'coming')
        .map((c) => (
          <Shape key={c.id} high={c.high} at={mix(g.from[c.high ? 'high' : 'low'], g.door, clamp((t - c.from) / NET_MS))} />
        ))}
      {marks.map((m) => {
        const k = clamp((t - m.t) / MARK_MS);
        if (m.what === 'refused') {
          // It turns back at the door, before it takes a place.
          const at = mix(g.door, [g.door[0] - (narrow ? 18 : 50), g.server.y + g.server.h + (narrow ? 4 : 0)], k);
          return (
            <g key={m.id} opacity={(1 - k * 0.6).toFixed(2)}>
              <Shape high={m.high} at={at} color="var(--bad)" hollow />
              <Cross at={at} />
            </g>
          );
        }
        const late = m.what === 'late';
        return (
          <g key={m.id} opacity={(1 - k * 0.7).toFixed(2)}>
            <Shape high={m.high} at={mix([g.worker[0] + 30, g.worker[1]], g.out, k)} color={late ? 'var(--muted)' : 'var(--ok)'} hollow={late} />
          </g>
        );
      })}
      <HandText x={g.score.title[0]} y={g.score.title[1] + 1} size={14} anchor="start" color="var(--muted)">
        {`calls that ended in the last ${WINDOW_MS / 1000} s`}
      </HandText>
      <Score l={l} t={t} high x={g.score.high[0]} y={g.score.high[1]} />
      <Score l={l} t={t} high={false} x={g.score.low[0]} y={g.score.low[1]} />
    </g>
  );
}

/** Draws one moment of one or two servers. It holds no state of its own. */
export default function ShedView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  return (
    <SketchSvg width={g.width} height={g.lane * w.lanes.length - 12} label="Calls arrive at a server with one queue and one worker. Diamonds are high priority, circles are low priority.">
      {w.lanes.map((l, i) => (
        <LaneView key={i} id={i} g={g} l={l} t={w.t} />
      ))}
      {w.lanes.length > 1 && <line x1={12} x2={g.width - 12} y1={g.lane - 14} y2={g.lane - 14} stroke="var(--border)" />}
    </SketchSvg>
  );
}
