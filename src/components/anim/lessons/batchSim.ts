/**
 * One GPU that runs one iteration after another, with a scheduler between them (Orca, iteration-level
 * scheduling). Time is in milliseconds. One word of an answer stands for one token, and one memory slot
 * holds the keys and values of one token. The values are examples.
 */

export const LANES = 3;
export const BASE_MS = 40;
export const READ_MS = 10;
export const WRITE_MS = 4;
/** Far longer than a real scheduler needs, so that joins and leaves can be seen. */
export const SCHED_MS = 44;
/** One chip move. Leavers move in the first half of a scheduler turn and joiners in the second, so they never collide. */
export const MOVE_MS = SCHED_MS / 2;
/** Tokens per iteration in chunked mode, answer tokens and prompt tokens together (vLLM max_num_batched_tokens). */
export const BUDGET = 8;
export const QUEUE_MAX = 4;
export const SENT_SHOWN = 4;
/** A few more are kept, so that the oldest can fade out when a whole batch leaves at once. */
export const SENT_MAX = SENT_SHOWN + LANES;
/** Iterations that ended longer ago than this are forgotten. */
export const HISTORY_MS = 1200;
/** Background traffic tops the server up to this many requests. */
const SUPPLY_MIN = 2;
export const LONG = { prompt: 24, maxOut: 4, out: 4 };

export type Scheduling = 'iteration' | 'request';
export type Prompting = 'whole' | 'chunked';
/** `i` can be a fraction when a move starts before the last one ended. */
export type Place = { at: 'queue' | 'lane' | 'sent'; i: number };

export interface Spec {
  prompt: number;
  /** The client's limit for the answer. Memory is booked for it. */
  maxOut: number;
  /** The real answer length. The scheduler does not know it. */
  out: number;
}

export interface Request extends Spec {
  id: number;
  name: string;
  arrivedAt: number;
  /** Prompt tokens read so far. */
  read: number;
  made: number;
  lastTokenAt: number | null;
  firstTokenAt: number | null;
  /** Longest wait between two tokens of this answer. */
  maxGap: number;
  joinedAt: number | null;
  sentAt: number | null;
  place: Place;
  from: Place;
  movedAt: number;
}

export interface Work {
  request: number;
  name: string;
  lane: number;
  /** `idle`: finished, but held in the batch until the others finish. */
  kind: 'read' | 'write' | 'idle';
  /** Prompt tokens read in this iteration, and before it. */
  read: number;
  before: number;
  prompt: number;
  /** A token comes out when the iteration ends. */
  token: boolean;
  last: boolean;
}

export interface Iteration {
  n: number;
  start: number;
  end: number;
  work: Work[];
  done: boolean;
}

export interface World {
  t: number;
  scheduling: Scheduling;
  prompting: Prompting;
  memory: number;
  requests: Request[];
  /** Ids, first come first. */
  queue: number[];
  lanes: (number | null)[];
  /** The last request of each lane, so that its answer stays on screen. */
  shown: (number | null)[];
  /** Ids, newest first. */
  sent: number[];
  iterations: Iteration[];
  count: number;
  nextId: number;
  /** Scripted arrivals, soonest first. */
  arrivals: (Spec & { at: number })[];
  /** Seed of the small background traffic. Null in scenes. */
  supply: number | null;
}

export type Action = { type: 'short' } | { type: 'long' } | { type: 'prompting'; to: Prompting };

export const need = (r: Spec) => r.prompt + r.maxOut;
export const byId = (w: World, id: number) => w.requests.find((r) => r.id === id)!;
export const booked = (w: World) => w.lanes.reduce<number>((sum, id) => sum + (id === null ? 0 : need(byId(w, id))), 0);
export const current = (w: World) => {
  const it = w.iterations[w.iterations.length - 1];
  return it && !it.done ? it : null;
};
export const iteration = (w: World, n: number) => w.iterations.find((i) => i.n === n);
export const named = (w: World, name: string) => w.requests.find((r) => r.name === name);
/** The first waiting request when memory, not the batch limit, keeps it out. */
export function blocked(w: World) {
  const head = w.queue.length ? byId(w, w.queue[0]) : null;
  const free = w.memory - booked(w);
  return head && w.lanes.includes(null) && need(head) > free ? { id: head.id, name: head.name, need: need(head), free } : null;
}

export const letter = (id: number) => String.fromCharCode(65 + (id % 26));

export const ease = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));

/** `t` is the start of the move. It can be later than `now`. */
function move(r: Request, place: Place, t: number, now: number) {
  if (r.place.at === place.at && r.place.i === place.i) return;
  const k = ease((now - r.movedAt) / MOVE_MS);
  // A move that is still under way continues from where the request is now.
  if (k === 1) r.from = r.place;
  else if (k > 0 && r.from.at === r.place.at) r.from = { at: r.from.at, i: r.from.i + (r.place.i - r.from.i) * k };
  r.place = place;
  r.movedAt = t;
}

function send(w: World, lane: number, t: number) {
  const r = byId(w, w.lanes[lane]!);
  r.sentAt = t;
  w.lanes[lane] = null;
  w.sent = [r.id, ...w.sent].slice(0, SENT_MAX);
  w.sent.forEach((id, i) => move(byId(w, id), { at: 'sent', i }, t, t));
}

function prune(w: World) {
  const keep = new Set([...w.queue, ...w.lanes, ...w.shown, ...w.sent]);
  w.requests = w.requests.filter((r) => keep.has(r.id));
  w.iterations = w.iterations.filter((i) => !i.done || i.end > w.t - HISTORY_MS);
}

/** The scheduler's turn: let requests in, then plan exactly one iteration. */
function schedule(w: World, t: number) {
  // The first turn has no leavers to wait for.
  const joinAt = t && t + MOVE_MS;
  if (w.scheduling === 'iteration' || w.lanes.every((id) => id === null)) {
    while (w.queue.length) {
      const r = byId(w, w.queue[0]);
      const lane = w.lanes.indexOf(null);
      if (lane < 0 || booked(w) + need(r) > w.memory) break;
      w.queue.shift();
      w.lanes[lane] = r.id;
      w.shown[lane] = r.id;
      r.joinedAt = t;
      move(r, { at: 'lane', i: lane }, joinAt, t);
    }
    w.queue.forEach((id, i) => move(byId(w, id), { at: 'queue', i }, joinAt, t));
  }
  const batch = w.lanes.flatMap((id, lane) => (id === null ? [] : [{ r: byId(w, id), lane }]));
  if (!batch.length) return;
  const work: Work[] = [];
  const base = ({ r, lane }: { r: Request; lane: number }) => ({ request: r.id, name: r.name, lane, prompt: r.prompt, before: r.read, read: 0 });
  for (const x of batch) {
    const { r } = x;
    if (r.read < r.prompt) continue;
    if (r.made < r.out) work.push({ ...base(x), kind: 'write', token: true, last: r.made + 1 === r.out });
    else work.push({ ...base(x), kind: 'idle', token: false, last: false });
  }
  // Answer tokens go first. Prompt tokens fill what is left of the budget, oldest request first.
  let room = w.prompting === 'chunked' ? BUDGET - work.length : Infinity;
  for (const x of batch.filter((y) => y.r.read < y.r.prompt).sort((a, b) => a.r.id - b.r.id)) {
    const read = Math.min(x.r.prompt - x.r.read, room);
    if (read <= 0) continue;
    room -= read;
    const token = x.r.read + read === x.r.prompt;
    work.push({ ...base(x), kind: 'read', read, token, last: token && x.r.out === 1 });
  }
  const ms = BASE_MS + work.reduce((sum, x) => sum + (x.kind === 'read' ? READ_MS * x.read : WRITE_MS), 0);
  w.iterations.push({ n: ++w.count, start: t + SCHED_MS, end: t + SCHED_MS + ms, work, done: false });
}

/** The iteration ended: hand out the new tokens and let finished requests go. */
function collect(w: World, it: Iteration, t: number) {
  it.done = true;
  for (const x of it.work) {
    const r = byId(w, x.request);
    r.read += x.read;
    if (!x.token) continue;
    r.made++;
    if (r.lastTokenAt !== null) r.maxGap = Math.max(r.maxGap, t - r.lastTokenAt);
    r.firstTokenAt ??= t;
    r.lastTokenAt = t;
  }
  const finished = (id: number | null) => id !== null && byId(w, id).made === byId(w, id).out;
  const all = w.lanes.every((id) => id === null || finished(id));
  // Bottom lane first: it is nearest to the exit, so nobody overtakes on the way out.
  for (let lane = LANES - 1; lane >= 0; lane--) if (finished(w.lanes[lane]) && (w.scheduling === 'iteration' || all)) send(w, lane, t);
}

function arrive(w: World, spec: Spec, t: number) {
  if (w.queue.length >= QUEUE_MAX || need(spec) > w.memory) return;
  const id = w.nextId++;
  const place: Place = { at: 'queue', i: w.queue.length };
  w.requests.push({ prompt: spec.prompt, maxOut: spec.maxOut, out: spec.out, id, name: letter(id), arrivedAt: t, read: 0, made: 0, lastTokenAt: null, firstTokenAt: null, maxGap: 0, joinedAt: null, sentAt: null, place, from: { at: 'queue', i: QUEUE_MAX }, movedAt: t });
  w.queue.push(id);
}

function random(w: World): number {
  const s = (w.supply = (w.supply! + 0x6d2b79f5) | 0);
  let x = Math.imul(s ^ (s >>> 15), 1 | s);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

function shortSpec(w: World): Spec {
  const pick = (from: number, to: number) => from + Math.floor(random(w) * (to - from + 1));
  const prompt = pick(2, 4);
  const out = pick(5, 10);
  return { prompt, out, maxOut: out + pick(0, 3) };
}

export function nextEventAt(w: World): number {
  const it = current(w);
  let gpu = Infinity;
  if (it) gpu = it.start > w.t ? it.start : it.end;
  else {
    // With nothing left to run, the last leavers still need one scheduler turn to get out.
    const last = w.iterations[w.iterations.length - 1];
    if (last && w.t < last.end + SCHED_MS) gpu = last.end + SCHED_MS;
  }
  return Math.min(gpu, w.arrivals[0]?.at ?? Infinity);
}

function event(w: World, t: number) {
  const it = current(w);
  if (it && it.end === t) {
    collect(w, it, t);
    while (w.supply !== null && w.queue.length + w.lanes.filter((id) => id !== null).length < SUPPLY_MIN) arrive(w, shortSpec(w), t);
    schedule(w, t);
    prune(w);
  }
  while (w.arrivals[0]?.at === t) arrive(w, w.arrivals.shift()!, t);
  // An idle GPU does not wait: the scheduler takes its turn as soon as a request is there.
  if (!current(w) && w.queue.length) schedule(w, t);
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
  if (a.type === 'prompting') w.prompting = a.to;
  else {
    // A scene that the reader takes over gets background traffic from here on.
    w.supply ??= 1;
    arrive(w, a.type === 'long' ? LONG : shortSpec(w), w.t);
    if (!current(w)) schedule(w, w.t);
    prune(w);
  }
  return w;
}

export interface Setup {
  memory: number;
  scheduling?: Scheduling;
  prompting?: Prompting;
  /** Already waiting when the clock starts. */
  waiting: Spec[];
  arrivals?: (Spec & { at: number })[];
  seed?: number;
}

export function world({ memory, scheduling = 'iteration', prompting = 'whole', waiting, arrivals = [], seed }: Setup): World {
  const w: World = { t: 0, scheduling, prompting, memory, requests: [], queue: [], lanes: Array<number | null>(LANES).fill(null), shown: Array<number | null>(LANES).fill(null), sent: [], iterations: [], count: 0, nextId: 0, arrivals: [...arrivals], supply: seed ?? null };
  for (const spec of waiting) {
    const id = w.nextId++;
    const place: Place = { at: 'queue', i: w.queue.length };
    w.requests.push({ ...spec, id, name: letter(id), arrivedAt: 0, read: 0, made: 0, lastTokenAt: null, firstTokenAt: null, maxGap: 0, joinedAt: null, sentAt: null, place, from: place, movedAt: 0 });
    w.queue.push(id);
  }
  // The first turn runs at time 0, so that the reader sees everyone leave the line and join.
  if (w.queue.length) schedule(w, 0);
  return w;
}
