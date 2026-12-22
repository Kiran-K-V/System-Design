/**
 * Two servers, each with its own clock, write one key into a database (`store`) that keeps the write with the larger stamp
 * (last write wins). Time is in milliseconds. `t` is true time, which no machine in the model can read.
 * Drift is far larger than in real life, so that it shows in a few seconds.
 */

export type Server = 0 | 1;
export const NAMES = ['A', 'B'] as const;
/** A write travels to the store, the store compares, then the answer travels back. */
export const GO_MS = 1200;
export const COMPARE_MS = 1400;
export const REPLY_MS = 900;
export const SYNC_MS = 1200;
export const PUSH_MS = 5000;
export const MAX_ERROR_MS = 10_000;
/** A smaller correction is too small to show as a jump. */
export const JUMP_MS = 500;
/** A stamp has the same precision as the clock on screen. */
export const STAMP_MS = 100;
const TICK_MS = 100;
/** Writes kept for the drawing. */
const KEEP = 4;

export interface Clock {
  /** Error (clock minus true time) at time `ref`, and how fast it grows per ms of true time. */
  base: number;
  ref: number;
  rate: number;
  /** The last time a sync moved this clock. `by` is negative for a step back. */
  step: { at: number; by: number } | null;
}

export interface Write {
  value: number;
  server: Server;
  phase: 'queued' | 'going' | 'compare' | 'reply' | 'done';
  /** Start and end of the current phase. */
  from: number;
  at: number;
  /** True time of the write, and the time its server's clock showed. Set when the write is sent. */
  sentAt: number;
  stamp: number;
  /** Set when the store decides. `against` is the stamp it compared with, or null for an empty store. */
  kept: boolean | null;
  against: number | null;
}

export interface World {
  t: number;
  rng: number;
  clocks: [Clock, Clock];
  writes: Write[];
  nextValue: number;
  store: { value: number; stamp: number; sentAt: number; server: Server } | null;
  /** The latest write in true time that the store has decided on. The store itself cannot know this. */
  newest: { value: number; sentAt: number } | null;
  /** A time sync on its way to the servers. */
  sync: { from: number; at: number } | null;
}

export type Action = { type: 'write'; server: Server; after?: number } | { type: 'sync' } | { type: 'push'; server: Server };

export function world(seed: number, errors: [number, number] = [0, 0], rates: [number, number] = [0, 0]): World {
  const clock = (i: Server): Clock => ({ base: errors[i], ref: 0, rate: rates[i], step: null });
  return { t: 0, rng: seed, clocks: [clock(0), clock(1)], writes: [], nextValue: 1, store: null, newest: null, sync: null };
}

function random(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

export const errorAt = (c: Clock, t: number) => Math.max(-MAX_ERROR_MS, Math.min(MAX_ERROR_MS, c.base + c.rate * (t - c.ref)));
/** What the server's clock shows at true time `t`. */
export const reading = (w: World, server: Server, t = w.t) => t + errorAt(w.clocks[server], t);
export const gap = (w: World) => Math.abs(errorAt(w.clocks[0], w.t) - errorAt(w.clocks[1], w.t));
export const lastWrite = (w: World, server: Server) => w.writes.findLast((x) => x.server === server);
/** A server is busy with a write until the answer is back. */
export const writing = (w: World, server: Server) => w.writes.some((x) => x.server === server && x.phase !== 'done');
/** The step to mark on a server's clock just after a sync, or 0. */
export function jump(w: World, server: Server) {
  const step = w.clocks[server].step;
  return step && w.t - step.at < 3000 && Math.abs(step.by) >= JUMP_MS ? step.by : 0;
}

export type Dated = Pick<Write, 'value' | 'server' | 'sentAt' | 'stamp' | 'kept'>;
/** The two writes to compare with true time, earlier first: the stored one, and the newest other one. */
export function truthPair(w: World): Dated[] {
  const sent: Dated[] = w.writes.filter((x) => x.phase !== 'queued').sort((a, b) => a.sentAt - b.sentAt || a.value - b.value);
  if (!w.store) return sent.slice(-2);
  const stored: Dated = { ...w.store, kept: true };
  const other = sent.findLast((x) => x.value !== stored.value);
  return (other ? [stored, other] : [stored]).sort((a, b) => a.sentAt - b.sentAt || a.value - b.value);
}
/** Both writes are decided, and the earlier one carries the larger stamp. */
export const misordered = (pair: Dated[]) => pair.length === 2 && pair.every((x) => x.kept !== null) && pair[0].stamp > pair[1].stamp;
/** The store holds an older value although a newer write reached it. */
export const wrong = (w: World) => !!w.store && !!w.newest && w.store.value !== w.newest.value;

function send(w: World, x: Write) {
  const stamp = Math.floor(reading(w, x.server) / STAMP_MS) * STAMP_MS;
  Object.assign(x, { phase: 'going', from: w.t, at: w.t + GO_MS, sentAt: w.t, stamp });
}

function advance(w: World, x: Write) {
  if (x.phase === 'queued') return send(w, x);
  if (x.phase === 'going') return void Object.assign(x, { phase: 'compare', from: w.t, at: w.t + COMPARE_MS });
  if (x.phase === 'reply') return void Object.assign(x, { phase: 'done', from: w.t, at: Infinity });
  // The whole rule of last write wins. Nothing here knows which write really came later.
  x.against = w.store?.stamp ?? null;
  x.kept = !w.store || x.stamp >= w.store.stamp;
  if (x.kept) w.store = { value: x.value, stamp: x.stamp, sentAt: x.sentAt, server: x.server };
  if (!w.newest || x.sentAt >= w.newest.sentAt) w.newest = { value: x.value, sentAt: x.sentAt };
  Object.assign(x, { phase: 'reply', from: w.t, at: w.t + REPLY_MS });
}

/** A time server corrects both clocks. A small error stays, because the answer takes time to travel. */
function correct(w: World) {
  w.clocks.forEach((c) => {
    const left = (random(w) < 0.5 ? -1 : 1) * Math.round(150 + random(w) * 100);
    Object.assign(c, { step: { at: w.t, by: left - errorAt(c, w.t) }, base: left, ref: w.t });
  });
  w.sync = null;
}

const tickAfter = (t: number) => (Math.floor(t / TICK_MS) + 1) * TICK_MS;
const busyAt = (w: World) => Math.min(w.sync?.at ?? Infinity, ...w.writes.map((x) => x.at));

/** The next thing worth stopping at. Clock ticks do not count. */
export const nextEventAt = (w: World) => Math.min(busyAt(w), w.t + 1000);

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const at = Math.min(tickAfter(w.t), busyAt(w));
    if (at > until) break;
    w.t = at;
    if (w.sync && w.sync.at <= at) correct(w);
    for (const x of w.writes) if (x.at <= at) advance(w, x);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  if (a.type === 'sync') w.sync ??= { from: w.t, at: w.t + SYNC_MS };
  else if (a.type === 'push') {
    const c = w.clocks[a.server];
    Object.assign(c, { base: Math.min(MAX_ERROR_MS, errorAt(c, w.t) + PUSH_MS), ref: w.t, step: null });
  } else {
    const x: Write = { value: w.nextValue++, server: a.server, phase: 'queued', from: w.t, at: w.t + (a.after ?? 0), sentAt: 0, stamp: 0, kept: null, against: null };
    if (!a.after) send(w, x);
    w.writes = [...w.writes, x].slice(-KEEP);
  }
  return w;
}
