/**
 * One topic with six partitions, read by one consumer group of three. Time is in milliseconds.
 * The group coordinator (a broker) learns about a crash only from missing heartbeats. The rebalance is
 * cooperative: only the partitions that move stop. An old owner that is alive commits before it lets go.
 */

export const PARTITIONS = 6;
export const NAMES = ['C1', 'C2', 'C3'];
export const HEARTBEAT_MS = 300;
/** Kafka's default session timeout is 45 s. This model uses a tenth of it. */
export const TIMEOUT_MS = 4500;
export const COMMIT_MS = 2500;
/** Time to process one record. One consumer can do about 4.5 per second. */
export const WORK_MS = 220;
/** Time between records, over all partitions: 5 per second. */
export const PRODUCE_MS = 200;
export const BURST_MS = 45;
export const BURST_FOR = 2500;
export const MOVE_MS = 900;
/** How long a reader takes to go back to the bookmark, as drawn. */
export const JUMP_MS = 400;
/** A new owner reads its first record this long after it gets the partition. */
export const READY_MS = 500;
/** Records kept per partition. Older ones are only counted. */
export const KEEP = 48;
/** The same key always hashes to the same partition. Here A and G go to P0, B and H to P1, and so on. */
export const partitionOfKey = (key: string) => (key.charCodeAt(0) - 65) % PARTITIONS;

export interface Rec {
  key: string;
  /** How many times a consumer has finished it. */
  runs: number;
}

export interface Partition {
  id: number;
  /** Offset of recs[0]. */
  base: number;
  recs: Rec[];
  committed: number;
  prevCommitted: number;
  committedAt: number;
  /** Next offset the owner reads. */
  pos: number;
  prevPos: number;
  movedAt: number;
  /** The owner starts no record here before this time. */
  readyAt: number;
  /** Its reader crashed, and the group has not caught up on it since. */
  hurt: boolean;
  /** Time the newest record arrived. */
  lastAt: number;
  owner: number | null;
  /** The group wants to move it, and waits for the old owner to finish its current record. */
  pending: number | null;
  move: { from: number | null; to: number; start: number; at: number } | null;
}

export interface Consumer {
  id: number;
  alive: boolean;
  /** The coordinator still counts it as part of the group. */
  member: boolean;
  lastBeat: number;
  nextBeat: number;
  nextCommit: number;
  job: { part: number; from: number; at: number } | null;
}

export interface World {
  t: number;
  rng: number;
  produced: number;
  nextProduce: number;
  /** Partitions still to get a record in this round, so that all of them fill at a similar rate. */
  bag: number[];
  burstUntil: number;
  parts: Partition[];
  consumers: Consumer[];
  rereads: number;
}

export type Action = { type: 'crash'; id: number } | { type: 'restart'; id: number } | { type: 'burst' };

function random(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

export const endOf = (p: Partition) => p.base + p.recs.length;
/** Records that nobody has read yet. Kafka's tools count from the bookmark instead. */
export const lag = (p: Partition) => endOf(p) - p.pos;
export const totalLag = (w: World) => w.parts.reduce((n, p) => n + lag(p), 0);
export const owned = (w: World, id: number) => w.parts.filter((p) => p.owner === id && !p.move);
/** Records this consumer finished but has not committed. */
export const uncommitted = (w: World, id: number) => owned(w, id).reduce((n, p) => n + p.pos - p.committed, 0);
export const moving = (w: World) => w.parts.filter((p) => p.move || p.pending !== null);
/** A partition that nobody reads right now. */
export const stalled = (w: World, p: Partition) => !!p.move || p.owner === null || !w.consumers[p.owner].alive;
const rereadOn = (p: Partition) => p.recs.filter((r, i) => r.runs === 1 && p.base + i >= p.pos).length;
/** Records that were finished once and will be read again. */
export const toReread = (w: World) => w.parts.reduce((n, p) => n + rereadOn(p), 0);

export function world(seed: number): World {
  const w: World = {
    t: 0,
    rng: seed,
    produced: 0,
    nextProduce: 0,
    bag: [],
    burstUntil: 0,
    rereads: 0,
    parts: Array.from({ length: PARTITIONS }, (_, id) => ({
      id, base: 0, recs: [], committed: 0, prevCommitted: 0, committedAt: -1e9, pos: 0, prevPos: 0, movedAt: -1e9, readyAt: 0, hurt: false, lastAt: -1e9,
      owner: Math.floor((id * NAMES.length) / PARTITIONS), pending: null, move: null,
    })),
    consumers: NAMES.map((_, id) => ({
      id, alive: true, member: true, lastBeat: 0, nextBeat: HEARTBEAT_MS,
      // Each consumer commits on its own clock.
      nextCommit: COMMIT_MS + id * 700, job: null,
    })),
  };
  return w;
}

function startMove(p: Partition, from: number | null, to: number, t: number) {
  p.owner = null;
  p.pending = null;
  p.move = { from, to, start: t, at: t + MOVE_MS };
}

/**
 * Splits the partitions evenly over the members and keeps as many as possible where they are.
 * A consumer that is alive gives a partition up only after its current record.
 */
function rebalance(w: World, t: number) {
  const members = w.consumers.filter((c) => c.member).map((c) => c.id);
  const holder = (p: Partition) => p.pending ?? p.move?.to ?? p.owner;
  if (!members.length) {
    for (const p of w.parts) Object.assign(p, { owner: null, pending: null, move: null });
    return;
  }
  const count = (id: number) => w.parts.filter((p) => holder(p) === id).length;
  // Members that hold more now get the larger shares, so fewer partitions move.
  const order = [...members].sort((a, b) => count(b) - count(a) || a - b);
  const quota = new Map(order.map((id, i) => [id, Math.floor(PARTITIONS / members.length) + (i < PARTITIONS % members.length ? 1 : 0)]));
  const target = new Map<number, number>();
  for (const p of w.parts) {
    const h = holder(p);
    if (h !== null && (quota.get(h) ?? 0) > 0) {
      target.set(p.id, h);
      quota.set(h, quota.get(h)! - 1);
    }
  }
  for (const p of w.parts) {
    if (target.has(p.id)) continue;
    const id = members.find((m) => quota.get(m)! > 0)!;
    target.set(p.id, id);
    quota.set(id, quota.get(id)! - 1);
  }
  for (const p of w.parts) {
    const to = target.get(p.id)!;
    if (p.move) {
      p.move.to = to;
    } else if (p.owner === null || !w.consumers[p.owner].member) {
      startMove(p, p.owner, to, t);
    } else {
      p.pending = to === p.owner ? null : to;
    }
  }
}

function commit(p: Partition, t: number) {
  if (p.committed === p.pos) return;
  Object.assign(p, { prevCommitted: p.committed, committed: p.pos, committedAt: t });
}

/** Lets go of partitions that are due to move, and gives idle consumers their next record. */
function settle(w: World, t: number) {
  for (const p of w.parts) {
    if (p.pending === null || p.owner === null) continue;
    const c = w.consumers[p.owner];
    // A dead owner cannot hand over. The partition waits for the session timeout.
    if (!c.alive || c.job?.part === p.id) continue;
    commit(p, t);
    startMove(p, p.owner, p.pending, t);
  }
  for (const c of w.consumers) {
    if (!c.alive || c.job) continue;
    let best: Partition | undefined;
    for (const p of w.parts) {
      if (p.owner !== c.id || p.move || p.pending !== null || t < p.readyAt || lag(p) === 0) continue;
      // The longest wait first. On a tie, the one read longest ago.
      if (!best || lag(p) > lag(best) || (lag(p) === lag(best) && p.movedAt < best.movedAt)) best = p;
    }
    if (best) c.job = { part: best.id, from: t, at: t + WORK_MS };
  }
  for (const p of w.parts) {
    if (p.hurt && !stalled(w, p) && t >= p.readyAt && lag(p) <= 1 && rereadOn(p) === 0) p.hurt = false;
  }
}

function produce(w: World, t: number) {
  if (!w.bag.length) w.bag = Array.from({ length: PARTITIONS }, (_, i) => i);
  const [part] = w.bag.splice(Math.floor(random(w) * w.bag.length), 1);
  // Two keys per partition.
  const key = String.fromCharCode(65 + part + (random(w) < 0.5 ? 0 : PARTITIONS));
  const p = w.parts[partitionOfKey(key)];
  p.recs.push({ key, runs: 0 });
  p.lastAt = t;
  if (p.recs.length > KEEP) {
    p.recs.shift();
    p.base++;
  }
  w.produced++;
  w.nextProduce = t + (t < w.burstUntil ? BURST_MS : PRODUCE_MS);
}

function finish(w: World, c: Consumer, t: number) {
  const p = w.parts[c.job!.part];
  c.job = null;
  if (p.pos >= endOf(p)) return;
  const rec = p.recs[p.pos - p.base];
  if (rec && ++rec.runs === 2) w.rereads++;
  Object.assign(p, { prevPos: p.pos, pos: p.pos + 1, movedAt: t });
}

export function nextEventAt(w: World): number {
  let at = w.nextProduce;
  for (const c of w.consumers) {
    if (c.alive) at = Math.min(at, c.nextBeat, c.nextCommit, c.job?.at ?? Infinity);
    else if (c.member) at = Math.min(at, c.lastBeat + TIMEOUT_MS);
  }
  for (const p of w.parts) {
    if (p.move) at = Math.min(at, p.move.at);
    else if (p.readyAt > w.t) at = Math.min(at, p.readyAt);
  }
  return at;
}

/** Handles one event due at time t. */
function step(w: World, t: number) {
  for (const p of w.parts) {
    if (p.move?.at !== t) continue;
    const { to } = p.move;
    p.move = null;
    p.owner = to;
    p.readyAt = t + READY_MS;
    // The new owner starts at the bookmark, not where the old owner stopped.
    if (p.pos !== p.committed) Object.assign(p, { prevPos: p.pos, pos: p.committed, movedAt: t });
    return;
  }
  for (const c of w.consumers) {
    if (c.alive && c.job?.at === t) return finish(w, c, t);
    if (c.alive && c.nextBeat === t) {
      c.lastBeat = t;
      c.nextBeat = t + HEARTBEAT_MS;
      return;
    }
    if (c.alive && c.nextCommit === t) {
      for (const p of owned(w, c.id)) commit(p, t);
      c.nextCommit = t + COMMIT_MS;
      return;
    }
    if (!c.alive && c.member && c.lastBeat + TIMEOUT_MS === t) {
      c.member = false;
      return rebalance(w, t);
    }
  }
  // Nothing else is due when a new owner only becomes ready.
  if (w.nextProduce === t) produce(w, t);
}

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const at = nextEventAt(w);
    if (at > until) break;
    w.t = at;
    step(w, at);
    settle(w, at);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  const t = w.t;
  if (a.type === 'burst') {
    w.burstUntil = t + BURST_FOR;
    w.nextProduce = Math.min(w.nextProduce, t + BURST_MS);
    return w;
  }
  const c = w.consumers[a.id];
  if (a.type === 'crash' && c.alive) {
    // The record in progress is lost with the process.
    c.alive = false;
    c.job = null;
    for (const p of w.parts) if ((p.move ? p.move.to : p.owner) === c.id) p.hurt = true;
  } else if (a.type === 'restart' && !c.alive && !c.member) {
    Object.assign(c, { alive: true, member: true, lastBeat: t, nextBeat: t + HEARTBEAT_MS, nextCommit: t + COMMIT_MS });
    rebalance(w, t);
    settle(w, t);
  }
  return w;
}
