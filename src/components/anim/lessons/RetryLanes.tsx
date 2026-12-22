import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { BIN_MS, BINS, count, HERD, inTime, queued, WORK_MS, working, type Call, type Lane, type Request, type World } from './retrySim.ts';

const LANE_H = 236;
const MID = 84;
const DOT = 4.5;
const ROWS = 6;
/** Highest bar for steady traffic, in calls per 100 ms. */
const STEADY_TOP = 18;

interface Layout {
  width: number;
  /** Center of the first client, and the distance between clients. */
  clients: number;
  step: number;
  /** Right end of the queue. The server box starts after it. */
  queueEnd: number;
  place: number;
  server: number;
}
const WIDE: Layout = { width: 720, clients: 34, step: 15, queueEnd: 572, place: 15, server: 638 };
const NARROW: Layout = { width: 380, clients: 18, step: 11, queueEnd: 288, place: 11, server: 334 };
const QUEUE_ROWS = 4;

const clientAt = (g: Layout, slot: number) => [g.clients + Math.floor(slot / ROWS) * g.step, MID + ((slot % ROWS) - (ROWS - 1) / 2) * 15] as const;
/** Place 0 is next in line. Places fill top to bottom, away from the server. */
const placeAt = (g: Layout, i: number, limit: number) => {
  const rows = Math.min(QUEUE_ROWS, limit > 10 ? QUEUE_ROWS : 1);
  return [g.queueEnd - g.place / 2 - Math.floor(i / rows) * g.place, MID + ((i % rows) - (rows - 1) / 2) * g.place] as const;
};

function Client({ g, r, t }: { g: Layout; r: Request; t: number }) {
  const [x, y] = clientAt(g, r.slot);
  if (r.state === 'ok') return <circle cx={x} cy={y} r={DOT} fill="var(--ok)" />;
  if (r.state === 'failed') return <circle cx={x} cy={y} r={DOT} fill="var(--bad)" />;
  if (r.state === 'calling') return <circle cx={x} cy={y} r={DOT} fill="none" stroke="var(--accent)" strokeWidth={1.5} />;
  const filled = Math.min(1, (t - r.from) / (r.at - r.from));
  return (
    <g>
      <circle cx={x} cy={y} r={DOT + 0.5} fill="none" stroke="var(--warn)" strokeWidth={1.5} />
      <circle cx={x} cy={y} r={(DOT * filled).toFixed(2)} fill="var(--warn)" />
    </g>
  );
}

function CallDot({ x, y, c }: { x: number; y: number; c: Call }) {
  const color = c.abandoned ? 'var(--muted)' : c.phase === 'back' ? (c.ok ? 'var(--ok)' : 'var(--bad)') : c.retry ? 'var(--warn)' : 'var(--accent)';
  return <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r={DOT} fill={c.abandoned ? 'var(--bg)' : color} stroke={color} strokeWidth={1.5} />;
}

function Flight({ g, c, t, gate }: { g: Layout; c: Call; t: number; gate: number }) {
  const [x1, y1] = clientAt(g, c.slot);
  const p = (t - c.from) / (c.at - c.from);
  const [x2, y2] = c.phase === 'back' && c.ok ? [g.server, MID] : [gate, MID + (y1 - MID) * 0.6];
  const k = c.phase === 'back' ? 1 - p : p;
  return <CallDot x={x1 + (x2 - x1) * k} y={y1 + (y2 - y1) * k} c={c} />;
}

function Arrivals({ g, l, t }: { g: Layout; l: Lane; t: number }) {
  const left = 34;
  const right = g.width - 12;
  const base = 222;
  const height = 52;
  const limit = BIN_MS / WORK_MS;
  const top = l.nextFresh === Infinity ? HERD : STEADY_TOP;
  const first = Math.max(0, Math.floor(t / BIN_MS) - BINS + 1);
  const w = (right - left) / BINS;
  const h = (n: number) => (Math.min(n, top) / top) * height;
  return (
    <g>
      <HandText x={left} y={base - height - 12} size={14} anchor="start" color="var(--muted)">
        {'calls reaching the server'}
      </HandText>
      {Array.from({ length: BINS }, (_, k) => {
        const b = l.arrivals[first + k];
        if (!b) return null;
        const x = left + k * w;
        return (
          <g key={first + k}>
            <rect x={x} y={base - h(b.fresh)} width={w - 1.5} height={h(b.fresh)} fill="var(--accent)" />
            <rect x={x} y={base - h(b.fresh + b.retry)} width={w - 1.5} height={h(b.fresh + b.retry) - h(b.fresh)} fill="var(--warn)" />
          </g>
        );
      })}
      <line x1={left} x2={right} y1={base} y2={base} stroke="var(--muted)" />
      <line x1={left} x2={right} y1={base - h(limit)} y2={base - h(limit)} stroke="var(--ok)" strokeWidth={1.5} strokeDasharray="6 5" />
      <HandText x={right} y={base - height - 12} size={14} anchor="end" color="var(--ok)">
        {'- - server limit'}
      </HandText>
    </g>
  );
}

function LaneView({ g, l, t, id }: { g: Layout; l: Lane; t: number; id: number }) {
  const line = queued(l);
  const now = working(l);
  const limit = l.rules.queueLimit;
  const gate = placeAt(g, limit - 1, limit)[0] - g.place;
  const herd = l.nextFresh === Infinity;
  const trouble = l.trouble && (l.trouble.kind === 'frozen' ? 'frozen' : 'restarting');
  return (
    <g transform={`translate(0 ${id * LANE_H})`}>
      <HandText x={12} y={16} size={16} anchor="start">
        {l.label}
      </HandText>
      <HandText x={g.width - 12} y={g === NARROW ? 34 : 16} size={16} anchor="end" color="var(--muted)">
        {herd ? `answered: ${count(l, 'ok')} of ${HERD}` : `answers in time: ${inTime(l, t)} per second`}
      </HandText>
      {Array.from({ length: limit }, (_, i) => {
        const [x, y] = placeAt(g, i, limit);
        return <rect key={i} x={x - g.place / 2 + 1} y={y - g.place / 2 + 1} width={g.place - 2} height={g.place - 2} rx={3} fill="none" stroke="var(--border)" />;
      })}
      <SketchBox cx={g.server} cy={MID} w={g === NARROW ? 72 : 104} h={60} r={8} seed={seedOf(`retry-server-${id}`)} stroke={trouble ? 'var(--bad)' : now ? 'var(--accent)' : 'var(--fg)'} dashed={!!trouble} />
      <HandText x={g.server} y={MID - 14} size={16}>
        Server
      </HandText>
      <HandText x={g.server} y={MID + 16} size={14} color={trouble ? 'var(--bad)' : 'var(--muted)'}>
        {trouble ?? (now ? '' : 'idle')}
      </HandText>
      {l.requests.map((r) => (
        <Client key={r.id} g={g} r={r} t={t} />
      ))}
      {line.map((c, i) => {
        const [x, y] = placeAt(g, i, limit);
        return <CallDot key={c.id} x={x} y={y} c={c} />;
      })}
      {now && <CallDot x={g.server} y={MID + 12} c={now} />}
      {l.calls.map((c) => (c.phase === 'out' || c.phase === 'back' ? <Flight key={c.id} g={g} c={c} t={t} gate={gate} /> : null))}
      <Arrivals g={g} l={l} t={t} />
    </g>
  );
}

/** Draws one moment of one or two lanes. It holds no state of its own. */
export default function RetryLanes({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  return (
    <SketchSvg width={g.width} height={LANE_H * w.lanes.length} label={w.lanes.map((l) => `${l.label}: clients on the left, a queue, and a server on the right`).join('. ')}>
      {w.lanes.map((l, i) => (
        <LaneView key={i} id={i} g={g} l={l} t={w.t} />
      ))}
    </SketchSvg>
  );
}
