/**
 * Events carry the second they happened (the stamp). They reach a job later, some out of order.
 * The job counts them in 10 second windows, either by its own clock (arrival) or by stamp.
 * With stamps, a watermark closes windows: largest stamp seen, minus the wait, minus 1 ms, taken
 * per source and then as the minimum over the sources that are not idle. It never moves back.
 * A window closes when the watermark reaches its end. Flink's values are 1 ms lower on both sides.
 * A stuck source keeps its events and later sends them in order. Time is in milliseconds.
 */

export const SIZE_MS = 10_000;
/** A source with no event for this long counts as idle, if idle detection is on. */
export const IDLE_MS = 8000;
/** How long the drawing takes to move the watermark, the view and a missed event. */
export const SLIDE_MS = 700;
export const SHORT_WAIT = 3000;
export const LONG_WAIT = 15_000;
/** Age of the stamp on the event that the free-play button sends. */
export const OLD_MS = 14_000;
/** Windows on screen. */
export const SHOWN = 3;
const RECENT = 8;
const LATE_KEPT = 4;
/** A stuck source keeps this many events. Past that it creates none. */
export const HELD_MAX = 30;
/** How long the drawing takes to move a missed event to the dropped row. */
export const LATE_MS = 1600;
const FLUSH_GAP = 250;
const FLUSH_MS = 1200;

export interface Planned {
  /** Second on the event, in ms. */
  stamp: number;
  /** When it reaches the job, if nothing holds it. */
  at: number;
  /** When it leaves the source. Later than the stamp for a phone that was offline. */
  sent?: number;
}

export interface SourceSpec {
  name: string;
  plan: Planned[];
  /** After the plan, one event every `every` ms. */
  every: number;
}

export interface Source {
  name: string;
  plan: Planned[];
  every: number;
  /** Stamp of the next event to create after the plan. */
  nextStamp: number;
  rng: number;
  maxStamp: number | null;
  lastAt: number;
  idle: boolean;
  /** Stuck: its events pile up here and do not reach the job. */
  held: boolean;
  queue: number[];
  /** After a release, nothing from this source arrives before this time: it delivers in order. */
  freeAt: number;
  /** At the last release, a held event belonged to a window that was already closed. */
  lost: boolean;
}

export interface Flight {
  id: number;
  src: number;
  stamp: number;
  /** Leaves the source at `from`, reaches the job at `at`. */
  from: number;
  at: number;
  sent: boolean;
  /** Sent by the reader with a stamp in the past. */
  old?: boolean;
}

export interface Chip {
  id: number;
  stamp: number;
  at: number;
}

export interface Win {
  index: number;
  chips: Chip[];
  /** Events seen so far whose stamp falls in this window. It differs from the chips only in clock mode. */
  truth: number;
  /** Events dropped because this window had closed. */
  missed: number;
  closedAt: number | null;
}

export interface World {
  t: number;
  /** `clock`: windows by arrival time. `watermark`: windows by stamp. */
  mode: 'clock' | 'watermark';
  wait: number;
  idleness: boolean;
  sources: Source[];
  flights: Flight[];
  windows: Win[];
  /** -Infinity until every source that is not idle has sent an event. */
  wm: number;
  wmFrom: number;
  wmAt: number;
  /** First window on screen, and where the view scrolls from. */
  first: number;
  firstFrom: number;
  firstAt: number;
  late: Chip[];
  lateCount: number;
  /** Last stamps in the order they arrived. */
  recent: (Chip & { ooo: boolean; missed: boolean })[];
  maxStamp: number;
  nextId: number;
  /** A time after a visible change, so that a beat can stop when the drawing has caught up. */
  settleAt: number;
  /** Result of window 0 on the run before a replay. */
  before: { closedAt: number } | null;
}

export type Action =
  /** `wait` and `replay` start a new job. `sceneAct` handles them. */
  | { type: 'wait'; ms: number }
  | { type: 'hold'; src: number; on: boolean }
  | { type: 'idleness'; on: boolean }
  | { type: 'old' }
  | { type: 'replay'; wait: number };

function random(s: Source): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

export const windowOf = (ms: number) => Math.floor(ms / SIZE_MS);
export const lastMs = (index: number) => (index + 1) * SIZE_MS - 1;
export const winAt = (w: World, index: number) => w.windows.find((x) => x.index === index);
/** By the clock or by the watermark, can this window still take events? */
export const isClosed = (w: World, index: number) => (w.mode === 'clock' ? w.t : w.wm) >= lastMs(index);
export const settled = (w: World) => w.t >= w.settleAt;
/** The watermark of one source on its own. */
export const sourceWm = (w: World, s: Source) => (s.maxStamp === null ? -Infinity : s.maxStamp - w.wait - 1);

export function create(specs: SourceSpec[], opts: { mode?: World['mode']; wait?: number; seed?: number; idleness?: boolean } = {}): World {
  const { mode = 'watermark', wait = SHORT_WAIT, seed = 1, idleness = false } = opts;
  return {
    t: 0,
    mode,
    wait,
    idleness,
    sources: specs.map((p, i) => ({
      name: p.name,
      plan: p.plan.map((x) => ({ ...x })),
      every: p.every,
      nextStamp: p.plan.length ? Math.max(...p.plan.map((x) => x.stamp)) + p.every : (i + 1) * 1000,
      rng: seed * 31 + i,
      maxStamp: null,
      lastAt: 0,
      idle: false,
      held: false,
      queue: [],
      freeAt: 0,
      lost: false,
    })),
    flights: [],
    windows: [],
    wm: -Infinity,
    wmFrom: -Infinity,
    wmAt: 0,
    first: 0,
    firstFrom: 0,
    firstAt: 0,
    late: [],
    lateCount: 0,
    recent: [],
    maxStamp: 0,
    nextId: 0,
    settleAt: 0,
    before: null,
  };
}

const settle = (w: World, ms = SLIDE_MS) => (w.settleAt = Math.max(w.settleAt, w.t + ms));

function windowFor(w: World, index: number): Win {
  let x = winAt(w, index);
  if (!x) {
    x = { index, chips: [], truth: 0, missed: 0, closedAt: null };
    w.windows.push(x);
  }
  return x;
}

function scroll(w: World) {
  const newest = windowOf(w.mode === 'clock' ? w.t : w.maxStamp);
  const first = Math.max(0, newest - (SHOWN - 1));
  if (first <= w.first) return;
  Object.assign(w, { firstFrom: w.first, first, firstAt: w.t });
  settle(w);
  w.windows = w.windows.filter((x) => x.index >= first - 1);
}

/** Closes every window that the clock or the watermark has passed. */
function fire(w: World) {
  for (const x of w.windows) {
    if (x.closedAt === null && x.chips.length && isClosed(w, x.index)) {
      x.closedAt = w.t;
      settle(w);
    }
  }
}

function advance(w: World) {
  const active = w.sources.filter((s) => !s.idle);
  if (w.mode === 'watermark' && active.length) {
    const next = Math.min(...active.map((s) => sourceWm(w, s)));
    if (next > w.wm) {
      Object.assign(w, { wmFrom: w.wm, wm: next, wmAt: w.t });
      settle(w);
    }
  }
  fire(w);
}

/** The source sends an event, or keeps it if it is stuck. */
function depart(w: World, f: Flight) {
  const s = w.sources[f.src];
  if (s.held) {
    s.queue.push(f.stamp);
    s.queue.sort((a, b) => a - b);
    w.flights = w.flights.filter((x) => x !== f);
  } else f.sent = true;
}

function launch(w: World, src: number, stamp: number, from: number, at: number) {
  const s = w.sources[src];
  // Behind a backlog, a new event waits its turn.
  if (!s.held && s.freeAt > w.t) {
    at = s.freeAt = Math.max(at, s.freeAt + FLUSH_GAP);
    from = Math.max(from, at - FLUSH_MS);
  }
  const f: Flight = { id: w.nextId++, src, stamp, from, at, sent: false };
  w.flights.push(f);
  if (from <= w.t) depart(w, f);
  return f;
}

function arrive(w: World, f: Flight) {
  w.flights = w.flights.filter((x) => x !== f);
  const s = w.sources[f.src];
  const chip = { id: f.id, stamp: f.stamp, at: w.t };
  const ooo = f.stamp < w.maxStamp;
  w.maxStamp = Math.max(w.maxStamp, f.stamp);
  s.maxStamp = Math.max(s.maxStamp ?? 0, f.stamp);
  s.lastAt = w.t;
  s.idle = false;
  const own = windowOf(f.stamp);
  const missed = w.mode === 'watermark' && isClosed(w, own);
  if (w.mode === 'clock') {
    windowFor(w, windowOf(w.t)).chips.push(chip);
    windowFor(w, own).truth++;
  } else if (missed) {
    w.late = [...w.late, chip].slice(-LATE_KEPT);
    w.lateCount++;
    // A window left of the view keeps no count: nothing draws it.
    if (own >= w.first - 1) windowFor(w, own).missed++;
    settle(w, LATE_MS);
  } else if (own >= w.first - 1) {
    const x = windowFor(w, own);
    x.chips.push(chip);
    x.truth++;
  }
  w.recent = [...w.recent, { ...chip, ooo, missed }].slice(-RECENT);
  scroll(w);
  advance(w);
}

function createNext(w: World, src: number) {
  const s = w.sources[src];
  const planned = s.plan.shift();
  if (planned) return launch(w, src, planned.stamp, planned.sent ?? planned.stamp, planned.at);
  const stamp = s.nextStamp;
  s.nextStamp += s.every;
  if (s.held && s.queue.length >= HELD_MAX) return;
  const r = random(s);
  // Most events are quick. About one in six takes long enough to arrive out of order.
  const delay = r < 0.83 ? 700 + Math.round(random(s) * 1300) : 3500 + Math.round(random(s) * 1000);
  launch(w, src, stamp, stamp, stamp + delay);
}

const bornAt = (s: Source) => (s.plan.length ? s.plan[0].stamp : s.nextStamp);
const idleDue = (w: World, s: Source) => (w.idleness && !s.idle ? Math.max(w.t, s.lastAt + IDLE_MS) : Infinity);
/** In clock mode a window closes by itself when the job clock reaches its end. */
const closeDue = (w: World) => (w.mode === 'clock' ? Math.min(Infinity, ...w.windows.filter((x) => x.closedAt === null).map((x) => lastMs(x.index))) : Infinity);
const flightDue = (f: Flight) => (f.sent ? f.at : f.from);

export function nextEventAt(w: World): number {
  return Math.min(closeDue(w), w.settleAt > w.t ? w.settleAt : Infinity, ...w.flights.map(flightDue), ...w.sources.map(bornAt), ...w.sources.map((s) => idleDue(w, s)));
}

function step(w: World) {
  const t = w.t;
  if (closeDue(w) <= t) return fire(w);
  const f = w.flights.find((x) => flightDue(x) <= t);
  if (f) return f.sent ? arrive(w, f) : depart(w, f);
  const born = w.sources.findIndex((s) => bornAt(s) <= t);
  if (born >= 0) return createNext(w, born);
  const quiet = w.sources.find((s) => idleDue(w, s) <= t);
  if (quiet) {
    quiet.idle = true;
    settle(w);
    advance(w);
  }
  // Otherwise the event is the end of a settle period: nothing changes.
}

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const at = nextEventAt(w);
    if (at > until || !Number.isFinite(at)) break;
    w.t = at;
    step(w);
    scroll(w);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  if (a.type === 'idleness') {
    w.idleness = a.on;
    if (!a.on) for (const s of w.sources) s.idle = false;
  } else if (a.type === 'old') {
    const stamp = Math.max(0, Math.floor((w.maxStamp - OLD_MS) / 1000) * 1000);
    launch(w, 0, stamp, w.t, w.t + FLUSH_MS).old = true;
  } else if (a.type === 'hold') {
    const s = w.sources[a.src];
    if (a.on === s.held) return w;
    s.held = a.on;
    if (a.on) {
      // Events already on the way still arrive. Events that have not left stay behind.
      s.freeAt = 0;
      for (const f of w.flights.filter((x) => x.src === a.src && !x.sent)) depart(w, f);
    } else if (s.queue.length) {
      const start = Math.max(w.t, ...w.flights.filter((f) => f.src === a.src).map((f) => f.at));
      s.lost = s.queue.some((stamp) => isClosed(w, windowOf(stamp)));
      const queue = s.queue;
      s.queue = [];
      queue.forEach((stamp, i) => launch(w, a.src, stamp, start + i * FLUSH_GAP, start + i * FLUSH_GAP + FLUSH_MS));
      s.freeAt = start + (queue.length - 1) * FLUSH_GAP + FLUSH_MS;
    }
  }
  return w;
}
