/**
 * Users call a router. The router has two providers, a main one and a backup, and a switch in front of the main one.
 * Time is in milliseconds. The switch is a circuit breaker (closed, open, half-open) with one more state:
 * after a good probe it ramps the main provider back in stages instead of closing at once.
 */

export const GAP_MS = 400;
/** Failures in a row on the main provider that open the switch. */
export const THRESHOLD = 3;
export const PAUSE_MS = 4000;
/** Legs of one call: user to router, router to provider, and the same two on the way back. */
export const IN_MS = 400;
export const RAIL_MS = 600;
export const WORK_MS = 300;
/** A broken provider holds a call this long before the router gives up on it. */
export const BROKEN_MS = 900;
/** A 429 is a fast refusal. */
export const LIMIT_MS = 200;
/** Ramp stages. `size` is how many user calls a stage lasts at least. After the last one the switch closes. */
export const STAGES = [
  { pct: 10, size: 10 },
  { pct: 50, size: 8 },
] as const;
/** The acceleration limit is an example: providers do not publish the exact rule. It counts calls in windows of this length. A window starts with a call. */
export const WINDOW_MS = 1500;
/** A provider with no recent traffic takes this many calls in a window. */
export const LIMIT_FLOOR = 3;
/** Each window may hold this many times the calls of the window before. */
export const LIMIT_GROWTH = 2;
export const HISTORY = 36;

export type Who = 'main' | 'backup';
export type SwitchState = 'closed' | 'open' | 'half-open' | 'ramp';
export type Result = 'ok' | 'error' | 'limit';
/** `in`: to the router. `out`: to a provider. `at`: inside it. `back`: to the router. `reply`: to the user. */
export type Phase = 'in' | 'out' | 'at' | 'back' | 'reply';
export type Answer = Who | 'none';

export interface Call {
  id: number;
  born: number;
  phase: Phase;
  from: number;
  at: number;
  to: Who | null;
  result: Result;
  /** Providers that already failed this call. */
  failed: Who[];
  probe: boolean;
  /** The switch's epoch when the call was sent. A late result from an older state is not counted. */
  epoch: number;
  answer: Answer | null;
}

export interface Switch {
  state: SwitchState;
  /** Main provider failures since its last success. */
  failures: number;
  epoch: number;
  since: number;
  /** Share of traffic for the main provider before the last change, for the drawing. */
  was: number;
  probing: boolean;
  stage: number;
  /** Counters of the present ramp stage. */
  sent: number;
  toMain: number;
  okMain: number;
  /** Adds the stage share for each call; at 100 the call goes to the main provider. */
  credit: number;
}

export interface Provider {
  broken: boolean;
  /** Start of the present window. */
  window: number;
  used: number;
  before: number;
  /** Time of the last 429 it sent. */
  limitedAt: number;
}

export interface Done {
  id: number;
  answer: Answer;
  /** The call failed at least once before this answer. */
  retried: boolean;
  ms: number;
  t: number;
}

export interface Totals {
  born: number;
  main: number;
  backup: number;
  none: number;
  /** Attempts that the main provider failed. */
  wasted: number;
  /** User calls sent to the main provider, probes not counted. */
  sentMain: number;
  probes: number;
  probeOk: number;
  probeFail: number;
  opened: number;
  /** 429 answers. */
  limited: number;
}

export interface World {
  t: number;
  rng: number;
  nextId: number;
  nextCall: number;
  /** Is there a switch at all? */
  guard: boolean;
  /** Do providers have an acceleration limit? */
  limit: boolean;
  sw: Switch;
  providers: Record<Who, Provider>;
  calls: Call[];
  history: Done[];
  /** Calls sent and calls to the main provider in each finished or running ramp stage of the last ramp. */
  ramped: { pct: number; sent: number; toMain: number }[];
  totals: Totals;
}

export type Action = { type: 'break' | 'heal'; who: Who };

function random(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

const provider = (before: number): Provider => ({ broken: false, window: 0, used: 0, before, limitedAt: -Infinity });

export function start(seed: number, opts: { guard?: boolean; limit?: boolean } = {}): World {
  return {
    t: 0,
    rng: seed,
    nextId: 1,
    nextCall: 0,
    guard: opts.guard ?? true,
    limit: opts.limit ?? false,
    sw: { state: 'closed', failures: 0, epoch: 0, since: -Infinity, was: 1, probing: false, stage: 0, sent: 0, toMain: 0, okMain: 0, credit: 50 },
    // The main provider has been taking all the traffic. The backup has taken none.
    providers: { main: provider(Math.floor(WINDOW_MS / GAP_MS)), backup: provider(0) },
    calls: [],
    history: [],
    ramped: [],
    totals: { born: 0, main: 0, backup: 0, none: 0, wasted: 0, sentMain: 0, probes: 0, probeOk: 0, probeFail: 0, opened: 0, limited: 0 },
  };
}

/** Share of new calls that the switch sends to the main provider. */
export const mainShare = (w: World) => (!w.guard || w.sw.state === 'closed' ? 1 : w.sw.state === 'ramp' ? STAGES[w.sw.stage].pct / 100 : 0);

/** When an open switch lets a probe through. */
export const probeAt = (w: World) => (w.sw.state === 'open' ? w.sw.since + PAUSE_MS : Infinity);

function setState(w: World, state: SwitchState, t: number, stage = 0) {
  const s = w.sw;
  const was = mainShare(w);
  Object.assign(s, { state, since: t, was, epoch: s.epoch + 1, probing: false, stage, sent: 0, toMain: 0, okMain: 0, credit: 50 });
  if (state === 'open') w.totals.opened++;
  if (state === 'closed' || state === 'ramp') s.failures = 0;
  if (state === 'ramp') {
    if (stage === 0) w.ramped = [];
    w.ramped.push({ pct: STAGES[stage].pct, sent: 0, toMain: 0 });
  }
}

/** True when the provider takes the call. It refuses a sudden rise in traffic. */
function admit(w: World, who: Who, t: number) {
  const p = w.providers[who];
  if (t - p.window >= WINDOW_MS) Object.assign(p, { before: t - p.window < 2 * WINDOW_MS ? p.used : 0, used: 0, window: t });
  if (w.limit && p.used >= Math.max(LIMIT_FLOOR, LIMIT_GROWTH * p.before)) return false;
  p.used++;
  return true;
}

function send(w: World, c: Call, to: Who, t: number) {
  Object.assign(c, { phase: 'out', from: t, at: t + RAIL_MS, to, result: 'ok', epoch: w.sw.epoch });
}

/** A call has reached the router from the user. The switch picks the provider. */
function route(w: World, c: Call, t: number) {
  const s = w.sw;
  let to: Who = 'main';
  if (w.guard) {
    if (s.state === 'open') to = 'backup';
    else if (s.state === 'half-open') {
      if (s.probing) to = 'backup';
      else {
        s.probing = c.probe = true;
        w.totals.probes++;
      }
    } else if (s.state === 'ramp') {
      s.credit += STAGES[s.stage].pct;
      if (s.credit >= 100) s.credit -= 100;
      else to = 'backup';
      s.sent++;
      if (to === 'main') s.toMain++;
      Object.assign(w.ramped[w.ramped.length - 1], { sent: s.sent, toMain: s.toMain });
    }
  }
  if (to === 'main' && !c.probe) w.totals.sentMain++;
  send(w, c, to, t);
}

/** The switch learns from the main provider's answers, but only from calls sent in its present state. */
function record(w: World, c: Call, ok: boolean, t: number) {
  const s = w.sw;
  if (!w.guard) return;
  if (c.probe) {
    w.totals[ok ? 'probeOk' : 'probeFail']++;
    if (c.epoch !== s.epoch) return;
    return setState(w, ok ? 'ramp' : 'open', t);
  }
  // A failure from an earlier stage counts too. Calls sent before the pause are all finished by now.
  if (s.state === 'ramp' && !ok) return setState(w, 'open', t);
  if (c.epoch !== s.epoch) return;
  if (s.state === 'closed') {
    s.failures = ok ? 0 : s.failures + 1;
    if (s.failures >= THRESHOLD) setState(w, 'open', t);
  } else if (s.state === 'ramp') s.okMain++;
}

/** A stage ends when it has lasted long enough and its share of calls came back well from the main provider. */
function advanceStage(w: World, t: number) {
  const s = w.sw;
  if (s.state !== 'ramp' || s.sent < STAGES[s.stage].size || s.okMain < Math.round((STAGES[s.stage].size * STAGES[s.stage].pct) / 100)) return;
  if (s.stage + 1 < STAGES.length) setState(w, 'ramp', t, s.stage + 1);
  else setState(w, 'closed', t);
}

function reply(c: Call, answer: Answer, t: number) {
  Object.assign(c, { phase: 'reply', answer, from: t, at: t + IN_MS });
}

function onResult(w: World, c: Call, t: number) {
  const who = c.to!;
  const ok = c.result === 'ok';
  if (who === 'main') {
    if (!ok) w.totals.wasted++;
    record(w, c, ok, t);
  }
  if (ok) {
    reply(c, who, t);
  } else {
    c.failed.push(who);
    const other: Who = who === 'main' ? 'backup' : 'main';
    // Each provider gets one try. No user call goes to the main provider while the switch holds traffic back.
    if (!c.failed.includes(other) && (other === 'backup' || mainShare(w) === 1)) {
      if (other === 'main') w.totals.sentMain++;
      send(w, c, other, t);
    } else reply(c, 'none', t);
  }
  advanceStage(w, t);
}

function step(w: World, c: Call, t: number) {
  switch (c.phase) {
    case 'in':
      return route(w, c, t);
    case 'out': {
      const p = w.providers[c.to!];
      c.result = p.broken ? 'error' : admit(w, c.to!, t) ? 'ok' : 'limit';
      if (c.result === 'limit') {
        p.limitedAt = t;
        w.totals.limited++;
      }
      return void Object.assign(c, { phase: 'at', from: t, at: t + (c.result === 'ok' ? WORK_MS : c.result === 'error' ? BROKEN_MS : LIMIT_MS) });
    }
    case 'at':
      return void Object.assign(c, { phase: 'back', from: t, at: t + RAIL_MS });
    case 'back':
      return onResult(w, c, t);
    case 'reply':
      w.calls = w.calls.filter((x) => x !== c);
      w.totals[c.answer!]++;
      w.history = [...w.history, { id: c.id, answer: c.answer!, retried: c.failed.length > 0, ms: t - c.born, t }].slice(-HISTORY);
  }
}

export const nextEventAt = (w: World) => Math.min(w.nextCall, probeAt(w), ...w.calls.map((c) => c.at));

function event(w: World, t: number) {
  if (probeAt(w) === t) return setState(w, 'half-open', t);
  const c = w.calls.find((x) => x.at === t);
  if (c) return step(w, c, t);
  w.nextCall = t + Math.round(GAP_MS * (0.95 + 0.1 * random(w)));
  w.totals.born++;
  w.calls.push({ id: w.nextId++, born: t, phase: 'in', from: t, at: t + IN_MS, to: null, result: 'ok', failed: [], probe: false, epoch: 0, answer: null });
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
  w.providers[a.who].broken = a.type === 'break';
  return w;
}
