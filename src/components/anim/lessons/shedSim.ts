/**
 * One server with one worker and one queue. Calls have high or low priority. Time is in milliseconds.
 * A shedding server refuses a low-priority call at the door when the queue is already long.
 * The server does not learn that a caller gave up, so it still does that work.
 * Lanes are separate servers on the same clock that receive the same calls, for side-by-side comparison.
 */

export const WORK_MS = 250;
export const NET_MS = 300;
export const TIMEOUT_MS = 2000;
/** A shedding server refuses low-priority calls when this many calls already wait. */
export const LOW_LIMIT = 3;
/** No server holds calls without limit. A full queue refuses every call. */
export const QUEUE_LIMIT = 32;
/** Mean time between calls. */
export const HIGH_EVERY = 500;
export const LOW_EVERY = 2000;
export const LOW_EVERY_OVERLOAD = 125;
/** The scores count the calls that ended in this stretch up to now. */
export const WINDOW_MS = 2000;
export const MARK_MS = 600;

export interface Call {
  id: number;
  high: boolean;
  phase: 'coming' | 'queued' | 'working';
  from: number;
  at: number;
  deadline: number;
  /** The caller stopped waiting. Nobody reads the answer. */
  gone: boolean;
}

export type Outcome = 'ok' | 'timeout' | 'refused';

export interface Lane {
  shed: boolean;
  overload: boolean;
  /** When the last overload ended. */
  calmAt: number;
  rng: number;
  nextId: number;
  nextHigh: number;
  nextLow: number;
  /** In queue order. */
  calls: Call[];
  /** Calls that ended lately: answered in time, timed out or refused. */
  recent: { t: number; high: boolean; outcome: Outcome }[];
  /** What just happened, for the drawing. `late` is finished work that nobody waits for. */
  marks: { t: number; id: number; high: boolean; what: 'ok' | 'late' | 'refused' }[];
  totals: Record<'high' | 'low', Record<Outcome, number>>;
}

export interface World {
  t: number;
  lanes: Lane[];
}

export type Action = { type: 'overload'; on: boolean } | { type: 'shed'; on: boolean };

function random(l: Lane): number {
  l.rng = (l.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(l.rng ^ (l.rng >>> 15), 1 | l.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
/** A whole number of ms within 20% of the mean. */
const gap = (l: Lane, mean: number) => Math.round(mean * (0.8 + 0.4 * random(l)));

export function lane(seed: number, shed: boolean): Lane {
  const none = () => ({ ok: 0, timeout: 0, refused: 0 });
  return { shed, overload: false, calmAt: 0, rng: seed, nextId: 1, nextHigh: 0, nextLow: 250, calls: [], recent: [], marks: [], totals: { high: none(), low: none() } };
}

export const queued = (l: Lane) => l.calls.filter((c) => c.phase === 'queued');
export const working = (l: Lane) => l.calls.find((c) => c.phase === 'working');

/**
 * Calls of one priority that ended in the last stretch, and how many of them were answered in time.
 * A call ends when its answer arrives, when its caller gives up, or when it is refused.
 */
export function inTime(l: Lane, t: number, high: boolean) {
  const mine = l.recent.filter((r) => r.high === high && r.t > t - WINDOW_MS);
  return { ok: mine.filter((r) => r.outcome === 'ok').length, all: mine.length };
}

function note(l: Lane, c: Call, outcome: Outcome, t: number) {
  l.totals[c.high ? 'high' : 'low'][outcome]++;
  l.recent = [...l.recent.filter((r) => r.t > t - WINDOW_MS), { t, high: c.high, outcome }];
}

function mark(l: Lane, c: Call, what: 'ok' | 'late' | 'refused', t: number) {
  l.marks = [...l.marks.filter((m) => m.t > t - MARK_MS), { t, id: c.id, high: c.high, what }];
}

function startWork(l: Lane, t: number) {
  if (working(l)) return;
  const next = queued(l)[0];
  if (next) Object.assign(next, { phase: 'working', from: t, at: t + WORK_MS });
}

function send(l: Lane, high: boolean, t: number) {
  l.calls.push({ id: l.nextId++, high, phase: 'coming', from: t, at: t + NET_MS, deadline: t + TIMEOUT_MS, gone: false });
}

const laneNext = (l: Lane) => Math.min(l.nextHigh, l.nextLow, ...l.calls.map((c) => Math.min(c.at, c.gone ? Infinity : c.deadline)));

function laneEvent(l: Lane, t: number) {
  const late = l.calls.find((c) => !c.gone && c.deadline === t);
  if (late) {
    late.gone = true;
    return note(l, late, 'timeout', t);
  }
  const c = l.calls.find((x) => x.at === t);
  if (c?.phase === 'coming') {
    const waiting = queued(l).length;
    l.calls = l.calls.filter((x) => x !== c);
    if (waiting >= QUEUE_LIMIT || (l.shed && !c.high && waiting >= LOW_LIMIT)) {
      note(l, c, 'refused', t);
      return mark(l, c, 'refused', t);
    }
    // Move it to the end so that array order is queue order.
    l.calls.push(Object.assign(c, { phase: 'queued', from: t, at: Infinity }));
    return startWork(l, t);
  }
  if (c) {
    l.calls = l.calls.filter((x) => x !== c);
    if (!c.gone) note(l, c, 'ok', t);
    mark(l, c, c.gone ? 'late' : 'ok', t);
    return startWork(l, t);
  }
  if (l.nextHigh === t) {
    l.nextHigh = t + gap(l, HIGH_EVERY);
    return send(l, true, t);
  }
  l.nextLow = t + gap(l, l.overload ? LOW_EVERY_OVERLOAD : LOW_EVERY);
  send(l, false, t);
}

export const nextEventAt = (w: World) => Math.min(...w.lanes.map(laneNext));

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const times = w.lanes.map(laneNext);
    const at = Math.min(...times);
    if (at > until) break;
    w.t = at;
    laneEvent(w.lanes[times.indexOf(at)], at);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  for (const l of w.lanes) {
    if (a.type === 'shed') l.shed = a.on;
    else if (l.overload !== a.on) {
      l.overload = a.on;
      if (!a.on) l.calmAt = w.t;
      // The new rate starts now, not after the wait that was already drawn.
      l.nextLow = a.on ? Math.min(l.nextLow, w.t + LOW_EVERY_OVERLOAD) : w.t + LOW_EVERY;
    }
  }
  return w;
}
