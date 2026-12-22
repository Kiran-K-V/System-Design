/**
 * A queue of jobs, a group of pods that work on them, and a Horizontal Pod Autoscaler that checks one signal on an
 * interval. Time is in milliseconds of cluster time.
 */

export const SLOTS = 4;
export const MIN_PODS = 3;
export const MAX_PODS = 8;
export const CHECK_MS = 15_000;
export const STEP_PODS = 4;
/** Time to place a pod, start it and pass its readiness probe. */
export const START_MS = 45_000;
/** Scale-down stabilization window: the loop acts on the highest pod count it wanted in this time. */
export const WINDOW_MS = 300_000;
export const CPU_TARGET = 60;
/** Waiting jobs per pod. */
export const QUEUE_TARGET = 2;
/** HPA does nothing while the signal is this close to the target. */
const TOLERANCE = 0.1;
export const WORK_MS = 16_000;
export const SLOW_WORK_MS = 48_000;
/** Share of a slow job's time that uses the CPU: the same 16 s of work as a fast job. The rest is waiting for the partner. */
const SLOW_DUTY = 1 / 3;
export const BASE_RATE = 0.36;
export const SPIKE_RATE = 1.2;
export const TRAVEL_MS = 3000;
export const QUEUE_CAP = 99;
export const SAMPLE_MS = 5000;
export const SAMPLES = 49;

export type Signal = 'cpu' | 'queue';

export interface Job {
  id: number;
  /** Place in the pod. */
  slot: number;
  from: number;
  at: number;
  /** Share of its slot's CPU that the job uses: 1 is all work, near 0 is all waiting. */
  duty: number;
}

export interface Pod {
  no: number;
  /** Fixed place in the drawing, 0 to MAX_PODS - 1. */
  pos: number;
  state: 'starting' | 'ready' | 'leaving';
  from: number;
  readyAt: number;
  jobs: Job[];
}

export interface Check {
  t: number;
  signal: Signal;
  /** Average CPU percent of the ready pods, or waiting jobs. */
  reading: number;
  /** Pods the formula asks for, before the limits and the scale-down wait. */
  raw: number;
  /** Pods before this check. */
  had: number;
  /** Pods after this check. */
  now: number;
  /** `wait`: it wants more pods, but leaving pods still hold every free place. */
  outcome: 'add' | 'wait' | 'keep' | 'hold' | 'max' | 'remove';
  /** Hold: when the last higher answer leaves the window. */
  holdUntil: number;
}

export interface World {
  t: number;
  rng: number;
  spike: boolean;
  slow: boolean;
  signal: Signal;
  windowMs: number;
  nextId: number;
  nextPod: number;
  nextArrival: number;
  nextCheck: number;
  nextSample: number;
  /** Jobs on their way to the queue. */
  incoming: { id: number; from: number; at: number }[];
  /** Waiting jobs, the next one first. */
  queue: number[];
  turnedAway: number;
  pods: Pod[];
  check: Check | null;
  checks: number;
  /** Recommendations inside the scale-down window. */
  recs: { t: number; n: number }[];
  history: { t: number; queue: number; ready: number; total: number }[];
  /** Changes the reader can see on the chart. */
  marks: { t: number; label: string }[];
  /** Longest queue since the last mark. */
  peak: number;
}

/** `skip` lets cluster time pass at once. Only a scene uses it, and its caption says so. */
export type Action = { type: 'spike'; on: boolean } | { type: 'slow'; on: boolean } | { type: 'signal'; signal: Signal } | { type: 'skip'; ms: number };

function random(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
const around = (w: World, mid: number, spread: number) => Math.round(mid * (1 - spread + 2 * spread * random(w)));
const gap = (w: World) => around(w, 1000 / (w.spike ? SPIKE_RATE : BASE_RATE), 0.35);

export const readyPods = (w: World) => w.pods.filter((p) => p.state === 'ready');
export const startingPods = (w: World) => w.pods.filter((p) => p.state === 'starting');
export const podCpu = (p: Pod) => Math.round((p.jobs.reduce((n, j) => n + j.duty, 0) * 100) / SLOTS);
export const cpuAverage = (w: World) => {
  const ready = readyPods(w);
  return ready.length ? Math.round(ready.reduce((n, p) => n + podCpu(p), 0) / ready.length) : 0;
};
export const busySlots = (w: World) => readyPods(w).reduce((n, p) => n + p.jobs.length, 0);
export const allBusy = (w: World) => busySlots(w) === readyPods(w).length * SLOTS;

export function createWorld(seed: number, signal: Signal = 'cpu', windowMs = WINDOW_MS): World {
  return {
    t: 0,
    rng: seed,
    spike: false,
    slow: false,
    signal,
    windowMs,
    nextId: 0,
    nextPod: MIN_PODS + 1,
    nextArrival: 0,
    nextCheck: CHECK_MS,
    nextSample: 0,
    incoming: [],
    queue: [],
    turnedAway: 0,
    pods: Array.from({ length: MIN_PODS }, (_, i) => ({ no: i + 1, pos: i, state: 'ready' as const, from: 0, readyAt: 0, jobs: [] })),
    check: null,
    checks: 0,
    recs: [{ t: 0, n: MIN_PODS }],
    history: [],
    marks: [],
    peak: 0,
  };
}

/** Free slots take waiting jobs. The least busy ready pod takes the next one. */
function dispatch(w: World, t: number) {
  while (w.queue.length) {
    const pod = readyPods(w)
      .filter((p) => p.jobs.length < SLOTS)
      .sort((a, b) => a.jobs.length - b.jobs.length || a.pos - b.pos)[0];
    if (!pod) break;
    let slot = 0;
    while (pod.jobs.some((j) => j.slot === slot)) slot++;
    const id = w.queue.shift()!;
    pod.jobs.push({ id, slot, from: t, at: t + around(w, w.slow ? SLOW_WORK_MS : WORK_MS, 0.2), duty: w.slow ? SLOW_DUTY : 1 });
  }
}

/** The pod count the formula asks for, as the Horizontal Pod Autoscaler computes it. */
export function formula(signal: Signal, reading: number, ready: number, starting: number): number {
  const current = ready + starting;
  if (signal === 'queue') {
    // Target per pod of an external number: the answer does not depend on how many pods are still starting.
    const ratio = reading / (current * QUEUE_TARGET);
    return Math.abs(ratio - 1) <= TOLERANCE ? current : Math.ceil(reading / QUEUE_TARGET);
  }
  const ratio = reading / CPU_TARGET;
  if (Math.abs(ratio - 1) <= TOLERANCE) return current;
  if (ratio < 1) return Math.ceil(ready * ratio);
  // Pods that are still starting count as 0%, so the loop does not order the same pods twice.
  const damped = (ratio * ready) / current;
  return damped <= 1 + TOLERANCE ? current : Math.ceil(current * damped);
}

function check(w: World, t: number) {
  const ready = readyPods(w).length;
  const starting = startingPods(w).length;
  const had = ready + starting;
  const reading = w.signal === 'cpu' ? cpuAverage(w) : w.queue.length;
  const raw = formula(w.signal, reading, ready, starting);
  const want = Math.min(MAX_PODS, Math.max(MIN_PODS, raw));
  w.recs = [...w.recs.filter((r) => r.t > t - w.windowMs), { t, n: want }];
  // Up: act at once. Down: use the highest answer in the window.
  // The default scale-up limit: one check may double the pods or add 4, whichever is more.
  const target = want >= had ? Math.min(want, Math.max(2 * had, had + STEP_PODS)) : Math.min(had, Math.max(...w.recs.map((r) => r.n)));
  let holdUntil = 0;
  let outcome: Check['outcome'] = 'keep';
  if (target > had) {
    const before = w.pods.length;
    for (let i = had; i < target; i++) {
      let pos = 0;
      while (w.pods.some((p) => p.pos === pos)) pos++;
      if (pos >= MAX_PODS) break;
      w.pods.push({ no: w.nextPod++, pos, state: 'starting', from: t, readyAt: t + around(w, START_MS, 0.08), jobs: [] });
    }
    outcome = w.pods.length > before ? 'add' : 'wait';
  } else if (target < had) {
    // A pod that leaves takes no new work, finishes its jobs and then goes. Starting pods go first.
    const order = [...w.pods].filter((p) => p.state !== 'leaving').sort((a, b) => Number(a.state === 'ready') - Number(b.state === 'ready') || a.jobs.length - b.jobs.length || b.pos - a.pos);
    for (const p of order.slice(0, had - target)) p.state = 'leaving';
    w.pods = w.pods.filter((p) => p.state !== 'leaving' || p.jobs.length > 0);
    outcome = 'remove';
  } else if (want < had) {
    outcome = 'hold';
    holdUntil = Math.max(...w.recs.filter((r) => r.n >= had).map((r) => r.t)) + w.windowMs;
  } else if (raw > MAX_PODS && had === MAX_PODS) outcome = 'max';
  const now = w.pods.filter((p) => p.state !== 'leaving').length;
  w.check = { t, signal: w.signal, reading, raw, had, now, outcome, holdUntil };
  w.checks++;
}

export const nextEventAt = (w: World) =>
  Math.min(w.nextArrival, w.nextCheck, w.nextSample, ...w.incoming.map((j) => j.at), ...w.pods.map((p) => (p.state === 'starting' ? p.readyAt : Infinity)), ...w.pods.flatMap((p) => p.jobs.map((j) => j.at)));

function event(w: World, t: number) {
  const pod = w.pods.find((p) => p.jobs.some((j) => j.at === t));
  if (pod) {
    pod.jobs.splice(pod.jobs.findIndex((j) => j.at === t), 1);
    if (pod.state === 'leaving' && !pod.jobs.length) w.pods = w.pods.filter((p) => p !== pod);
    return dispatch(w, t);
  }
  const started = w.pods.find((p) => p.state === 'starting' && p.readyAt === t);
  if (started) {
    started.state = 'ready';
    return dispatch(w, t);
  }
  const arrived = w.incoming.findIndex((j) => j.at === t);
  if (arrived >= 0) {
    const [job] = w.incoming.splice(arrived, 1);
    if (w.queue.length >= QUEUE_CAP) w.turnedAway++;
    else w.queue.push(job.id);
    dispatch(w, t);
    w.peak = Math.max(w.peak, w.queue.length);
    return;
  }
  if (w.nextArrival === t) {
    w.incoming.push({ id: w.nextId++, from: t, at: t + TRAVEL_MS });
    w.nextArrival = t + gap(w);
  } else if (w.nextCheck === t) {
    check(w, t);
    w.nextCheck = t + CHECK_MS;
  } else {
    w.history = [...w.history, { t, queue: w.queue.length, ready: readyPods(w).length, total: readyPods(w).length + startingPods(w).length }].slice(-SAMPLES);
    w.nextSample = t + SAMPLE_MS;
  }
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
  if (a.type === 'skip') return run(from, from.t + a.ms);
  const w = structuredClone(from);
  let label: string;
  if (a.type === 'spike') {
    w.spike = a.on;
    w.nextArrival = w.t + gap(w);
    label = a.on ? 'spike' : 'calm';
  } else if (a.type === 'slow') {
    w.slow = a.on;
    label = a.on ? 'partner slow' : 'partner ok';
  } else {
    w.signal = a.signal;
    label = a.signal === 'cpu' ? 'CPU signal' : 'queue signal';
  }
  w.marks = [...w.marks, { t: w.t, label }].slice(-4);
  w.peak = w.queue.length;
  return w;
}
