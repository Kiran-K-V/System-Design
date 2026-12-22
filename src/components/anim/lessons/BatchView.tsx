import { memo, useId } from 'react';
import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { BUDGET, LANES, MOVE_MS, SCHED_MS, SENT_SHOWN, blocked, byId, ease, need, type Iteration, type Place, type Request, type Work, type World } from './batchSim.ts';

/** An iteration longer than this makes the other answers look stuck. */
const LONG_MS = 150;
const CELL = 18;

interface Layout {
  width: number;
  height: number;
  /** Timeline: left, right and pixels per millisecond of GPU time. */
  left: number;
  right: number;
  scale: number;
  /** Width of a scheduler turn. It is not to scale, so that iterations stay the main thing. */
  gap: number;
  lanes: number[];
  numberY: number;
  timeY: number;
  queue: (i: number) => [number, number];
  queueW: number;
  sent: (i: number) => [number, number];
  sentW: number;
  laneX: number;
  laneW: number;
  /** The empty column between the places and the timeline. Requests move in and out through it. */
  gutter: number;
  /** The answer text of a lane: left edge, offsets of the text and of its status, and how many letters fit. */
  text: { x: number; dy: number; statusX: number; statusDy: number; fit: number; anchor: 'start' | 'end' };
  barLeft: number;
  barRight: number;
  barY: number;
}

const WIDE: Layout = {
  width: 720,
  height: 336,
  left: 106,
  right: 498,
  scale: 0.8,
  gap: 20,
  lanes: [98, 146, 194],
  numberY: 66,
  timeY: 226,
  queue: (i) => [114 + i * 92, 26],
  queueW: 84,
  sent: (i) => [122 + i * 36, 256],
  sentW: 30,
  laneX: 36,
  laneW: 56,
  gutter: 86,
  text: { x: 512, dy: -9, statusX: 512, statusDy: 11, fit: 23, anchor: 'start' },
  barLeft: 106,
  barRight: 710,
  barY: 314,
};
const NARROW: Layout = {
  width: 380,
  height: 404,
  left: 72,
  right: 372,
  scale: 0.52,
  gap: 14,
  lanes: [104, 170, 236],
  numberY: 78,
  timeY: 294,
  queue: (i) => [50 + i * 92, 40],
  queueW: 86,
  sent: (i) => [88 + i * 38, 322],
  sentW: 30,
  laneX: 24,
  laneW: 34,
  gutter: 56,
  text: { x: 74, dy: 29, statusX: 372, statusDy: 29, fit: 24, anchor: 'end' },
  barLeft: 8,
  barRight: 372,
  barY: 382,
};
/** Free room right of the present moment, where the word "scheduler" fits. */
const AHEAD = 62;

const WORDS = [
  'The sky looks blue because air scatters short light waves more than long ones',
  'Yes it does and here is why the cache keeps old keys',
  'Queues let the server take work at its own pace all day',
  'Sure here is a short plan for the trip to the coast next week',
  'Water boils at a lower heat high in the hills than by the sea',
  'First check the logs then look at the graphs for that hour',
].map((s) => s.split(' '));

const fix = (n: number) => Math.round(n * 10) / 10;

/** The words made so far, cut from the left so that the newest always shows. */
function answer(r: Request, fit: number) {
  const words = WORDS[r.id % WORDS.length];
  const all = Array.from({ length: r.made }, (_, i) => words[i % words.length]);
  let from = 0;
  while (all.slice(from).join(' ').length > fit) from++;
  return (from ? '…' : '') + all.slice(from).join(' ');
}

const Frame = memo(function Frame({ narrow }: { narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  return (
    <g>
      <HandText x={8} y={narrow ? 14 : 26} size={14} anchor="start" color="var(--muted)">
        {narrow ? 'Waiting line' : 'Waiting'}
      </HandText>
      <HandText x={8} y={g.numberY} size={14} anchor="start" color="var(--muted)">
        {narrow ? 'no.' : 'Iteration'}
      </HandText>
      <HandText x={8} y={g.timeY} size={14} anchor="start" color="var(--muted)">
        {narrow ? 'ms' : 'Time, ms'}
      </HandText>
      <HandText x={8} y={g.sent(0)[1]} size={14} anchor="start" color="var(--muted)">
        {narrow ? 'Sent' : 'Sent back'}
      </HandText>
      {!narrow && (
        <HandText x={g.text.x} y={g.numberY} size={14} anchor="start" color="var(--muted)">
          {'Answer on screen'}
        </HandText>
      )}
      {g.lanes.map((y, i) => (
        <g key={i}>
          <SketchBox cx={g.laneX} cy={y} w={g.laneW - 6} h={26} r={8} seed={seedOf(`batch-place-${i}`)} stroke="var(--muted)" dashed />
          {/* On a phone the line runs under the answer text, so that the text stays with its own lane. */}
          <line x1={g.left} x2={g.right} y1={y + (narrow ? 42 : 19)} y2={y + (narrow ? 42 : 19)} stroke="var(--border)" />
        </g>
      ))}
    </g>
  );
});

/** One iteration: as wide as the time it takes. It grows while the GPU works, and its tokens appear when it ends. */
function Column({ g, it, t, x0 }: { g: Layout; it: Iteration; t: number; x0: number }) {
  const x1 = x0 + (Math.min(t, it.end) - it.start) * g.scale;
  const w = x1 - x0;
  const top = g.lanes[0] - 19;
  const height = g.lanes[LANES - 1] + 19 - top;
  const long = it.end - it.start > LONG_MS;
  const mid = (x0 + x1) / 2;
  const label = fix(mid) > g.left + 14;
  return (
    <g>
      <rect x={fix(x0)} y={top} width={fix(w)} height={height} rx={4} fill={it.done ? 'none' : 'color-mix(in srgb, var(--accent) 10%, transparent)'} stroke="var(--border)" />
      {label && w >= 14 && (
        <HandText x={fix(mid)} y={g.numberY} size={14} color={it.done ? 'var(--muted)' : 'var(--accent)'}>
          {String(it.n)}
        </HandText>
      )}
      {label && w >= 22 && (
        <HandText x={fix(mid)} y={g.timeY} size={14} color={long ? 'var(--bad)' : 'var(--muted)'}>
          {String(Math.round(Math.min(t, it.end) - it.start))}
        </HandText>
      )}
      {it.work.map((work) => (
        <Cell key={work.request} g={g} work={work} x0={x0} x1={x1} done={it.done} age={t - it.end} long={long} />
      ))}
    </g>
  );
}

function Cell({ g, work, x0, x1, done, age, long }: { g: Layout; work: Work; x0: number; x1: number; done: boolean; age: number; long: boolean }) {
  const y = g.lanes[work.lane];
  const out = done && work.token;
  // The token sits at the right end of its column, because it exists only when the iteration ends.
  const cx = x1 - CELL / 2 - 1;
  const size = CELL * (0.7 + 0.3 * ease(age / 12));
  const blockEnd = x1 - (out ? CELL + 2 : 1);
  const block = blockEnd - x0 - 1;
  // A chunk shows how far into the prompt it gets, so that the progress can be seen from column to column.
  const upTo = work.before + work.read;
  const chunk = work.read < work.prompt;
  const text = block >= 108 ? (chunk ? `prompt: ${upTo} of ${work.prompt}` : `prompt: ${work.read} tokens`) : chunk && block >= 66 ? `${upTo} of ${work.prompt}` : chunk && block >= 42 ? `${upTo}/${work.prompt}` : block >= 12 ? String(chunk ? upTo : work.read) : '';
  const gapEnd = x1 - (out ? CELL + 4 : 4);
  return (
    <g>
      {work.kind === 'read' && block > 1 && (
        <>
          <rect x={fix(x0 + 1)} y={y - 13} width={fix(block)} height={26} rx={4} fill="color-mix(in srgb, var(--warn) 24%, var(--bg))" stroke="var(--warn)" strokeWidth={1.4} />
          {text && x0 + 1 + block / 2 > g.left + text.length * 3.5 && (
            <HandText x={fix(x0 + 1 + block / 2)} y={y + 1} size={14}>
              {text}
            </HandText>
          )}
        </>
      )}
      {work.kind === 'write' && long && gapEnd - x0 > 8 && (
        <>
          <line x1={fix(x0 + 4)} x2={fix(gapEnd)} y1={y} y2={y} stroke="var(--bad)" strokeWidth={2.2} strokeDasharray="3 6" />
          {gapEnd - x0 > 84 && (x0 + gapEnd) / 2 > g.left + 36 && (
            <HandText x={fix((x0 + gapEnd) / 2)} y={y - 9} size={14} color="var(--bad)">
              {'no token'}
            </HandText>
          )}
        </>
      )}
      {work.kind === 'idle' && done && (
        <g stroke="var(--muted)" strokeWidth={1.4} fill="none">
          <rect x={fix(cx - CELL / 2)} y={y - 12} width={CELL} height={24} rx={4} strokeDasharray="3 3" />
          <path d={`M${fix(cx - 5)} ${y - 5} l10 10 M${fix(cx + 5)} ${y - 5} l-10 10`} />
        </g>
      )}
      {out && cx - CELL / 2 >= g.left - 1 && (
        <>
          {work.last ? (
            <circle cx={fix(cx)} cy={y} r={fix(size / 2 + 2)} fill="color-mix(in srgb, var(--ok) 30%, var(--bg))" stroke="var(--ok)" strokeWidth={2.2} />
          ) : (
            <rect x={fix(cx - size / 2)} y={y - 12} width={fix(size)} height={24} rx={4} fill="color-mix(in srgb, var(--accent) 24%, var(--bg))" stroke="var(--accent)" strokeWidth={1.4} />
          )}
          <HandText x={fix(cx)} y={y + 1} size={14}>
            {work.name}
          </HandText>
        </>
      )}
    </g>
  );
}

/** Width of a request inside the gutter. */
const FLY = 24;
type Spot = [number, number];

function spot(g: Layout, p: Place): Spot {
  return p.at === 'queue' ? g.queue(p.i) : p.at === 'sent' ? g.sent(p.i) : [g.laneX, g.lanes[p.i]];
}
/** The corners of a move. In and out of a place, a request goes through the gutter, so it never crosses a label. */
function route(g: Layout, r: Request): Spot[] {
  const a = spot(g, r.from);
  const b = spot(g, r.place);
  return r.from.at === r.place.at ? [a, b] : [a, [g.gutter, a[1]], [g.gutter, b[1]], b];
}
const span = (points: Spot[]) => points.slice(1).reduce((sum, [x, y], i) => sum + Math.abs(x - points[i][0]) + Math.abs(y - points[i][1]), 0);
function along(points: Spot[], far: number): Spot {
  let rest = far;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const step = Math.abs(bx - ax) + Math.abs(by - ay);
    if (rest < step) return [ax + ((bx - ax) * rest) / step, ay + ((by - ay) * rest) / step];
    rest -= step;
  }
  return points[points.length - 1];
}

/** `pace` is the longest route of the requests that move together. They share one speed, so they keep their distance. */
function Chip({ g, r, t, stuck, pace }: { g: Layout; r: Request; t: number; stuck: boolean; pace: number }) {
  const points = route(g, r);
  const total = span(points);
  const k = ease((t - r.movedAt) / MOVE_MS);
  const far = Math.min(total, k * pace);
  const [cx, cy] = along(points, far).map(fix);
  const size = (p: Place) => (p.at === 'queue' ? g.queueW : p.at === 'sent' ? g.sentW : g.laneW);
  const flying = points.length > 2;
  // It shrinks as it sets off and grows as it lands.
  const w = flying ? fix(Math.max(FLY, size(r.from) - far * 2, size(r.place) - (total - far) * 2)) : size(r.place);
  const entered = r.arrivedAt > 0 ? ease((t - r.arrivedAt) / MOVE_MS) : 1;
  const gone = (p: Place) => p.at === 'sent' && p.i >= SENT_SHOWN;
  const opacity = gone(r.from) ? 0 : gone(r.place) ? 1 - k : entered;
  if (!opacity) return null;
  const here = far < total ? r.from.at : r.place.at;
  const tone = stuck ? 'var(--bad)' : r.place.at === 'sent' ? 'var(--ok)' : here === 'queue' ? 'var(--muted)' : 'var(--accent)';
  const inLine = r.place.at === 'queue' || (r.from.at === 'queue' && far === 0);
  const h = r.place.at === 'lane' && far === total ? 32 : 28;
  return (
    <g opacity={fix(opacity)}>
      <rect x={fix(cx - w / 2)} y={cy - h / 2} width={w} height={h} rx={8} fill={`color-mix(in srgb, ${tone} 14%, var(--bg))`} stroke={tone} strokeWidth={stuck ? 2.2 : 1.4} strokeDasharray={stuck ? '5 4' : undefined} />
      <HandText x={cx} y={cy + 1} size={inLine ? 14 : 16}>
        {inLine ? `${r.name} books ${need(r)}` : r.name}
      </HandText>
    </g>
  );
}

function Stream({ g, w, lane }: { g: Layout; w: World; lane: number }) {
  const id = w.shown[lane];
  if (id === null) return null;
  const r = byId(w, id);
  const at = g.text;
  const y = g.lanes[lane];
  const sent = r.sentAt !== null;
  const held = w.scheduling === 'request' && !sent;
  const gap = r.lastTokenAt !== null && !sent && r.made < r.out ? w.t - r.lastTokenAt : 0;
  let status = '';
  let tone = 'var(--muted)';
  if (sent) [status, tone] = ['✓ done', 'var(--ok)'];
  else if (gap > LONG_MS + SCHED_MS) [status, tone] = [`✕ frozen ${Math.round(gap / 10) * 10} ms`, 'var(--bad)'];
  else if (held && r.made === r.out) [status, tone] = ['done, not sent', 'var(--warn)'];
  else if (r.made === 0 && r.prompt > BUDGET) [status, tone] = ['reading prompt', 'var(--warn)'];
  const text = held ? (r.made ? `server holds ${r.made} ${r.made === 1 ? 'word' : 'words'}` : '') : answer(r, at.fit);
  // On a phone the text and its status share one line, so a long status takes the place of the older words.
  const shown = g === NARROW && status ? (held ? '' : answer(r, 34 - status.length)) : text;
  return (
    <g>
      {shown && (
        <HandText x={at.x} y={y + at.dy} size={14} anchor="start" color={held ? 'var(--muted)' : 'var(--fg)'}>
          {shown}
        </HandText>
      )}
      {status && (
        <HandText x={at.statusX} y={y + at.statusDy} size={14} anchor={at.anchor} color={tone}>
          {status}
        </HandText>
      )}
    </g>
  );
}

type Stuck = ReturnType<typeof blocked>;

interface Booking {
  r: Request;
  /** 1 for a full booking. Less while it opens or closes. */
  part: number;
}

/** Bookings in lane order. They open and close smoothly, so the ones behind them slide. */
function bookings(w: World): Booking[] {
  return w.lanes.flatMap((id, lane) => {
    const closing = w.requests.filter((r) => r.sentAt !== null && w.t - r.sentAt < MOVE_MS && r.from.at === 'lane' && r.from.i === lane).map((r) => ({ r, part: 1 - ease((w.t - r.sentAt!) / MOVE_MS) }));
    if (id === null) return closing;
    const r = byId(w, id);
    return [...closing, { r, part: ease((w.t - r.movedAt) / MOVE_MS) }];
  });
}

/** The KV memory: each request's booking, with the part that already holds tokens filled. */
function Memory({ g, w, stuck }: { g: Layout; w: World; stuck: Stuck }) {
  const { barLeft: left, barRight: right } = g;
  const slot = (right - left) / w.memory;
  const h = 26;
  const top = g.barY - h / 2;
  const drawn = bookings(w);
  const taken = drawn.reduce((sum, { r, part }) => sum + (part >= 0.5 ? need(r) : 0), 0);
  let at = left;
  return (
    <g>
      <HandText x={left} y={top - 13} size={14} anchor="start" color="var(--muted)">
        {`KV memory: ${taken} of ${w.memory} slots booked`}
      </HandText>
      {stuck && (
        <HandText x={right} y={top - 13} size={14} anchor="end" color="var(--bad)">
          {g === NARROW ? `✕ ${stuck.name} needs ${stuck.need}` : `✕ ${stuck.name} needs ${stuck.need}, ${stuck.free} free`}
        </HandText>
      )}
      <Slots left={left} right={right} top={top} h={h} memory={w.memory} />
      {drawn.map(({ r, part }) => {
        const x = at;
        const width = need(r) * slot * part;
        at += width;
        if (width < 3) return null;
        const used = Math.min(need(r), r.read + r.made) * slot * part;
        return (
          <g key={r.id}>
            <rect x={fix(x)} y={top} width={fix(used)} height={h} fill="color-mix(in srgb, var(--accent) 30%, var(--bg))" />
            <rect x={fix(x + 1)} y={top} width={fix(width - 2)} height={h} rx={4} fill="none" stroke="var(--accent)" strokeWidth={1.4} />
            {width >= 46 && (
              <HandText x={fix(x + width / 2)} y={g.barY + 1} size={14}>
                {`${r.name}: ${need(r)}`}
              </HandText>
            )}
          </g>
        );
      })}
    </g>
  );
}

const Slots = memo(function Slots({ left, right, top, h, memory }: { left: number; right: number; top: number; h: number; memory: number }) {
  const slot = (right - left) / memory;
  // Too many marks turn into a texture, so a big memory gets one mark for every 5 slots.
  const every = memory > 24 ? 5 : 1;
  return (
    <>
      <rect x={left} y={top} width={right - left} height={h} rx={4} fill="none" stroke="var(--border)" />
      {Array.from({ length: Math.ceil(memory / every) - 1 }, (_, i) => fix(left + (i + 1) * every * slot)).map((x) => (
        <line key={x} x1={x} x2={x} y1={top + h - 6} y2={top + h} stroke="var(--border)" />
      ))}
    </>
  );
});

/** Where iteration `it` starts on an endless timeline on which every scheduler turn is `g.gap` wide. */
const startOf = (g: Layout, it: Iteration) => (it.start - it.n * SCHED_MS) * g.scale + it.n * g.gap;

function presentOf(g: Layout, w: World) {
  const it = w.iterations[w.iterations.length - 1];
  if (!it) return w.t * g.scale;
  if (w.t < it.start) return startOf(g, it) - ((it.start - w.t) / SCHED_MS) * g.gap;
  return startOf(g, it) + (w.t - it.start) * g.scale;
}

/** Draws one moment of the server. It holds no state of its own. */
export default function BatchView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const clip = useId();
  const scroll = Math.max(0, presentOf(g, w) - (g.right - g.left - AHEAD));
  const last = w.iterations[w.iterations.length - 1];
  const turn = !!last && w.t < last.start && w.t > 0;
  // While a joiner still stands in the line, the request behind it is not the one at the gate.
  const stuck = w.requests.some((r) => r.place.at === 'lane' && w.t < r.movedAt) ? null : blocked(w);
  const together = (r: Request) => w.requests.filter((o) => o.movedAt === r.movedAt && o.from.at === r.from.at && o.place.at === r.place.at);
  return (
    <SketchSvg width={g.width} height={g.height} label="A GPU timeline. Each column is one iteration and its width is the time it takes. Requests wait in a line, take a place, gain one token per iteration, and leave when done. A memory bar shows the booked slots.">
      <clipPath id={clip}>
        <rect x={g.left - 1} y={g.numberY - 12} width={g.right - g.left + 3} height={g.timeY - g.numberY + 24} />
      </clipPath>
      <Frame narrow={narrow} />
      <g clipPath={`url(#${clip})`}>
        {w.iterations.map((it) => {
          const x0 = g.left + startOf(g, it) - scroll;
          return it.start < w.t && x0 + (it.end - it.start) * g.scale > g.left ? <Column key={it.n} g={g} it={it} t={w.t} x0={x0} /> : null;
        })}
      </g>
      {turn && (
        <HandText x={fix(g.left + startOf(g, last) - g.gap - scroll + 3)} y={g.numberY} size={14} anchor="start" color="var(--accent)">
          {'scheduler'}
        </HandText>
      )}
      {g.lanes.map((_, lane) => (
        <Stream key={lane} g={g} w={w} lane={lane} />
      ))}
      <Memory g={g} w={w} stuck={stuck} />
      {w.requests.map((r) =>
        r.place.at === 'lane' && w.lanes[r.place.i] !== r.id ? null : <Chip key={r.id} g={g} r={r} t={w.t} stuck={stuck?.id === r.id} pace={Math.max(...together(r).map((o) => span(route(g, o))))} />,
      )}
    </SketchSvg>
  );
}
