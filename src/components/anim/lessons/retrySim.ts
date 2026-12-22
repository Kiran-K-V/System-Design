import { waitMs, type Policy } from './relRetry.ts';

/**
 * Clients call one server that handles one call at a time from a bounded queue. Time is in milliseconds.
 * The server does not learn that a client timed out, so it still does the work of an abandoned call.
 * Lanes are separate worlds on the same clock, for side-by-side comparison.
 */

export const HERD = 24;
/** Time for one call. The server can finish 40 calls per second. */
export const WORK_MS = 25;
/** New requests per second in steady traffic. */
export const FRESH_PER_SEC = 28;
export const FREEZE_MS = 1000;
export const BIN_MS = 100;
export const BINS = 45;
const NET_MS = 40;
const BASE_MS = 200;
const CAP_MS = 10_000;
/** Each new request earns this much of a retry (the 10% ratio in the Google SRE book). */
const BUDGET_RATIO = 0.1;
const BUDGET_MAX = 3;

export interface Rules {
  policy: Policy;
  budget: boolean;
  /** Calls per request, the first one included. */
  maxCalls: number;
  timeoutMs: number;
  queueLimit: number;
}

export interface Request {
  id: number;
  /** Place in the client grid. */
  slot: number;
  made: number;
  lastWait: number;
  state: 'calling' | 'waiting' | 'ok' | 'failed';
  /** Waiting: the retry window. Calling: when the call times out. */
  from: number;
  at: number;
  call: number;
}

export interface Call {
  id: number;
  request: number;
  slot: number;
  retry: boolean;
  phase: 'out' | 'queued' | 'working' | 'back';
  from: number;
  at: number;
  ok: boolean;
  /** The client timed out. Nobody reads the answer. */
  abandoned: boolean;
}

export interface Lane {
  label: string;
  rules: Rules;
  rng: number;
  nextId: number;
  tokens: number;
  /** Time of the next new request. Infinity for a fixed herd. */
  nextFresh: number;
  trouble: { kind: 'errors' | 'frozen'; until: number } | null;
  requests: Request[];
  calls: Call[];
  /** Calls that reached the server, per 100 ms. */
  arrivals: { fresh: number; retry: number }[];
  /** Times of answers that a client was still waiting for, in the last second. */
  answered: number[];
  totalCalls: number;
  finishedAt: number | null;
}

export interface World {
  t: number;
  lanes: Lane[];
}

export type Action = { type: 'freeze' } | { type: 'policy'; policy: Policy } | { type: 'budget'; on: boolean };

function random(l: Lane): number {
  l.rng = (l.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(l.rng ^ (l.rng >>> 15), 1 | l.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

const isHerd = (l: Lane) => l.nextFresh === Infinity;
export const queued = (l: Lane) => l.calls.filter((c) => c.phase === 'queued');
export const working = (l: Lane) => l.calls.find((c) => c.phase === 'working');
export const count = (l: Lane, state: Request['state']) => l.requests.filter((r) => r.state === state).length;

function sendCall(l: Lane, r: Request, t: number) {
  const id = l.nextId++;
  l.calls.push({ id, request: r.id, slot: r.slot, retry: r.made > 0, phase: 'out', from: t, at: t + NET_MS, ok: false, abandoned: false });
  l.totalCalls++;
  Object.assign(r, { made: r.made + 1, state: 'calling', from: t, at: t + l.rules.timeoutMs, call: id });
}

function newRequest(l: Lane, t: number) {
  const taken = new Set(l.requests.map((r) => r.slot));
  let slot = 0;
  while (taken.has(slot)) slot++;
  const r: Request = { id: l.nextId++, slot, made: 0, lastWait: BASE_MS, state: 'calling', from: t, at: t, call: -1 };
  l.requests.push(r);
  l.tokens = Math.min(BUDGET_MAX, l.tokens + BUDGET_RATIO);
  sendCall(l, r, t);
}

function settle(l: Lane, r: Request, state: 'ok' | 'failed', t: number) {
  r.state = state;
  r.at = Infinity;
  if (state === 'ok') l.answered = [...l.answered, t].filter((x) => x > t - 1000);
  if (!isHerd(l)) l.requests = l.requests.filter((x) => x !== r);
  else if (l.requests.every((x) => x.state === 'ok' || x.state === 'failed')) l.finishedAt = t;
}

function callFailed(l: Lane, r: Request, t: number) {
  if (r.made >= l.rules.maxCalls) return settle(l, r, 'failed', t);
  if (l.rules.budget) {
    if (l.tokens < 1) return settle(l, r, 'failed', t);
    l.tokens -= 1;
  }
  const wait = Math.max(1, waitMs(l.rules.policy, r.made - 1, r.lastWait, { baseMs: BASE_MS, capMs: CAP_MS }, () => random(l)));
  Object.assign(r, { state: 'waiting', from: t, at: t + wait, lastWait: wait });
}

function startWork(l: Lane, t: number) {
  if (l.trouble || working(l)) return;
  const next = queued(l)[0];
  if (next) Object.assign(next, { phase: 'working', from: t, at: t + WORK_MS });
}

function reply(c: Call, ok: boolean, t: number) {
  Object.assign(c, { phase: 'back', ok, from: t, at: t + NET_MS });
}

function onCall(l: Lane, c: Call, t: number) {
  switch (c.phase) {
    case 'out': {
      const bin = (l.arrivals[Math.floor(t / BIN_MS)] ??= { fresh: 0, retry: 0 });
      bin[c.retry ? 'retry' : 'fresh']++;
      if (l.trouble?.kind === 'errors' || queued(l).length >= l.rules.queueLimit) return reply(c, false, t);
      // Move it to the end so that array order is queue order.
      l.calls = [...l.calls.filter((x) => x !== c), c];
      Object.assign(c, { phase: 'queued', from: t, at: Infinity });
      return startWork(l, t);
    }
    case 'working':
      reply(c, true, t);
      return startWork(l, t);
    case 'back': {
      l.calls = l.calls.filter((x) => x !== c);
      const r = l.requests.find((x) => x.id === c.request);
      if (!r || c.abandoned) return;
      if (c.ok) settle(l, r, 'ok', t);
      else callFailed(l, r, t);
    }
  }
}

const laneNext = (l: Lane) => Math.min(l.nextFresh, l.trouble?.until ?? Infinity, ...l.calls.map((c) => c.at), ...l.requests.map((r) => r.at));

function laneEvent(l: Lane, t: number) {
  if (l.trouble?.until === t) {
    l.trouble = null;
    return startWork(l, t);
  }
  const call = l.calls.find((c) => c.at === t);
  if (call) return onCall(l, call, t);
  const r = l.requests.find((x) => x.at === t);
  if (r?.state === 'waiting') return sendCall(l, r, t);
  if (r) {
    const c = l.calls.find((x) => x.id === r.call);
    if (c) c.abandoned = true;
    return callFailed(l, r, t);
  }
  newRequest(l, t);
  l.nextFresh = t + 1000 / FRESH_PER_SEC;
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
    if (a.type === 'policy') l.rules.policy = a.policy;
    else if (a.type === 'budget') l.rules.budget = a.on;
    else {
      l.trouble = { kind: 'frozen', until: w.t + FREEZE_MS };
      // The call in progress goes back to the front of the queue.
      const c = working(l);
      if (c) {
        Object.assign(c, { phase: 'queued', at: Infinity });
        l.calls = [c, ...l.calls.filter((x) => x !== c)];
      }
    }
  }
  return w;
}

function lane(label: string, rules: Rules, seed: number): Lane {
  return { label, rules, rng: seed, nextId: 0, tokens: BUDGET_MAX, nextFresh: Infinity, trouble: null, requests: [], calls: [], arrivals: [], answered: [], totalCalls: 0, finishedAt: null };
}

/** All clients call at once while the server restarts, so every first call fails. */
export function herd(label: string, policy: Policy, seed: number): Lane {
  const l = lane(label, { policy, budget: false, maxCalls: 6, timeoutMs: 1000, queueLimit: 6 }, seed);
  l.trouble = { kind: 'errors', until: NET_MS + 20 };
  for (let i = 0; i < HERD; i++) newRequest(l, 0);
  return l;
}

/** Steady traffic below the server's limit. */
export function steady(label: string, policy: Policy, budget: boolean, seed: number): Lane {
  const l = lane(label, { policy, budget, maxCalls: 3, timeoutMs: 300, queueLimit: 40 }, seed);
  l.nextFresh = 0;
  return l;
}

/** Answers per second that arrived while the client was still waiting. */
export const inTime = (l: Lane, t: number) => l.answered.filter((x) => x > t - 1000).length;
export const healthy = (l: Lane, t: number) => !l.trouble && inTime(l, t) >= FRESH_PER_SEC - 2 && queued(l).length < 4;
