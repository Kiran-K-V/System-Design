/**
 * One caller with a small pool of threads, one dependency, and an optional circuit breaker on the wire between them.
 * Time is in milliseconds. Every request that the caller accepts holds one thread until it has an answer.
 * The breaker rules follow Martin Fowler's "CircuitBreaker" article: closed, open, half-open.
 */

export const THREADS = 8;
/** Failures in a row that open the breaker. The value in Fowler's example code. */
export const THRESHOLD = 5;
export const RESET_MS = 5000;
export const TIMEOUT_MS = 3000;
/** One way on the network. */
export const NET_MS = 250;
/** Work at a healthy dependency. */
export const DEP_MS = 150;
/** Work for a request that only needs the caller. */
export const OWN_MS = 500;
/** Mean time between requests of each kind. */
export const DEP_EVERY = 180;
export const OWN_EVERY = 500;
/** How long a passing mark stays in the state, for the drawing. */
export const MARK_MS = 600;
export const ANSWERS = 16;

export type State = 'closed' | 'open' | 'half-open';
/** `dep` requests call the dependency. `own` requests only need the caller. */
export type Kind = 'dep' | 'own';
export type Why = 'ok' | 'timeout' | 'error' | 'refused' | 'nothread';

export interface Request {
  id: number;
  kind: Kind;
  thread: number;
  /** Own work, or a call on its way out, at the dependency, or on its way back. */
  phase: 'own' | 'out' | 'at' | 'back';
  start: number;
  from: number;
  /** End of this phase. Infinity while the dependency hangs. */
  at: number;
  deadline: number;
  ok: boolean;
  probe: boolean;
  /** The breaker's epoch when the call left. A late result from an older state is not counted. */
  epoch: number;
}

export interface Breaker {
  on: boolean;
  state: State;
  /** Failures since the last success. */
  failures: number;
  /** Goes up on every change of state. */
  epoch: number;
  /** When the present state began. */
  since: number;
  probing: boolean;
  /** Requests with a lower id were made before the breaker was last turned on. */
  firstId: number;
}

export interface Totals {
  depOk: number;
  timeout: number;
  error: number;
  /** Calls that an open or half-open breaker failed at once. */
  refused: number;
  ownOk: number;
  /** Requests that need only the caller and got a thread. */
  ownTaken: number;
  /** Requests that found no free thread. */
  ownNoThread: number;
  depNoThread: number;
  probeOk: number;
  probeFail: number;
  opened: number;
}

export interface Mark {
  t: number;
  why: Why;
  kind: Kind;
  thread: number;
}

export interface World {
  t: number;
  rng: number;
  nextId: number;
  nextDep: number;
  nextOwn: number;
  hung: boolean;
  /** The dependency answers the next call with an error. */
  blip: boolean;
  breaker: Breaker;
  requests: Request[];
  marks: Mark[];
  /** What users got back, newest last. */
  answers: { kind: Kind; why: Why }[];
  totals: Totals;
}

export type Action = { type: 'hang' } | { type: 'heal' } | { type: 'blip' } | { type: 'breaker'; on: boolean };

function random(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
/** A whole number of ms within 20% of the mean. */
const gap = (w: World, mean: number) => Math.round(mean * (0.8 + 0.4 * random(w)));

export function start(seed: number, on: boolean): World {
  return {
    t: 0,
    rng: seed,
    nextId: 1,
    nextDep: 0,
    nextOwn: 100,
    hung: false,
    blip: false,
    breaker: { on, state: 'closed', failures: 0, epoch: 0, since: 0, probing: false, firstId: 1 },
    requests: [],
    marks: [],
    answers: [],
    totals: { depOk: 0, timeout: 0, error: 0, refused: 0, ownOk: 0, ownTaken: 0, ownNoThread: 0, depNoThread: 0, probeOk: 0, probeFail: 0, opened: 0 },
  };
}

export const busy = (w: World) => w.requests.length;
export const waiting = (w: World) => w.requests.filter((r) => r.kind === 'dep').length;
/** When an open breaker lets a probe through. */
export const probeAt = (w: World) => (w.breaker.on && w.breaker.state === 'open' ? w.breaker.since + RESET_MS : Infinity);

function setState(w: World, state: State, t: number) {
  const b = w.breaker;
  Object.assign(b, { state, since: t, epoch: b.epoch + 1, probing: false });
  if (state === 'open') w.totals.opened++;
  if (state === 'closed') b.failures = 0;
}

function mark(w: World, t: number, why: Why, kind: Kind, thread: number) {
  w.marks = [...w.marks.filter((m) => m.t > t - MARK_MS), { t, why, kind, thread }];
  w.answers = [...w.answers, { kind, why }].slice(-ANSWERS);
}

/** The breaker learns from a finished call, but only from calls made in its present state. */
function record(w: World, r: Request, ok: boolean, t: number) {
  const b = w.breaker;
  if (!b.on || r.epoch !== b.epoch) return;
  if (r.probe) {
    w.totals[ok ? 'probeOk' : 'probeFail']++;
    return setState(w, ok ? 'closed' : 'open', t);
  }
  b.failures = ok ? 0 : b.failures + 1;
  if (b.failures >= THRESHOLD) setState(w, 'open', t);
}

function arrive(w: World, kind: Kind, t: number) {
  const taken = new Set(w.requests.map((r) => r.thread));
  let thread = 0;
  while (taken.has(thread)) thread++;
  if (thread >= THREADS) {
    w.totals[kind === 'own' ? 'ownNoThread' : 'depNoThread']++;
    return mark(w, t, 'nothread', kind, -1);
  }
  const b = w.breaker;
  let probe = false;
  if (kind === 'dep' && b.on && b.state !== 'closed') {
    if (b.state === 'open' || b.probing) {
      w.totals.refused++;
      // It needs a thread only for a moment, so it does not take one in the model.
      return mark(w, t, 'refused', kind, -1);
    }
    probe = b.probing = true;
  }
  const own = kind === 'own';
  if (own) w.totals.ownTaken++;
  w.requests.push({
    id: w.nextId++,
    kind,
    thread,
    phase: own ? 'own' : 'out',
    start: t,
    from: t,
    at: t + (own ? OWN_MS : NET_MS),
    deadline: own ? Infinity : t + TIMEOUT_MS,
    ok: true,
    probe,
    epoch: b.epoch,
  });
}

function finish(w: World, r: Request, why: 'ok' | 'timeout' | 'error', t: number) {
  w.requests = w.requests.filter((x) => x !== r);
  if (r.kind === 'own') w.totals.ownOk++;
  else {
    w.totals[why === 'ok' ? 'depOk' : why]++;
    record(w, r, why === 'ok', t);
  }
  mark(w, t, why, r.kind, r.thread);
}

function advance(w: World, r: Request, t: number) {
  if (r.phase === 'own') return finish(w, r, 'ok', t);
  if (r.phase === 'back') return finish(w, r, r.ok ? 'ok' : 'error', t);
  if (r.phase === 'at') return void Object.assign(r, { phase: 'back', from: t, at: t + NET_MS });
  if (w.blip) {
    w.blip = false;
    return void Object.assign(r, { phase: 'back', ok: false, from: t, at: t + NET_MS });
  }
  Object.assign(r, { phase: 'at', from: t, at: w.hung ? Infinity : t + DEP_MS });
}

export const nextEventAt = (w: World) => Math.min(w.nextDep, w.nextOwn, probeAt(w), ...w.requests.map((r) => Math.min(r.at, r.deadline)));

function event(w: World, t: number) {
  if (probeAt(w) === t) return setState(w, 'half-open', t);
  const late = w.requests.find((r) => r.deadline === t);
  if (late) return finish(w, late, 'timeout', t);
  const r = w.requests.find((x) => x.at === t);
  if (r) return advance(w, r, t);
  if (w.nextDep === t) {
    w.nextDep = t + gap(w, DEP_EVERY);
    return arrive(w, 'dep', t);
  }
  w.nextOwn = t + gap(w, OWN_EVERY);
  arrive(w, 'own', t);
}

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const at = nextEventAt(w);
    if (at > until) break;
    w.t = at;
    event(w, at);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  if (a.type === 'blip') w.blip = true;
  else if (a.type === 'breaker') {
    if (w.breaker.on === a.on) return w;
    Object.assign(w.breaker, { on: a.on, state: 'closed', failures: 0, since: w.t, probing: false, epoch: w.breaker.epoch + 1, firstId: w.nextId });
  } else {
    w.hung = a.type === 'hang';
    // A hung dependency answers nothing, so a planned error is dropped.
    if (w.hung) w.blip = false;
    for (const r of w.requests) if (r.phase === 'at') r.at = w.hung ? Infinity : w.t + DEP_MS;
  }
  return w;
}
