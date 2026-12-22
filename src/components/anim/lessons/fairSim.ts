/**
 * Three teams share one provider limit. The limit is a tap: it drips one token at a time, split 5 to 3 to 2.
 * A request takes COST tokens from its team's bucket, or is turned away. Time is in milliseconds.
 *
 * "shared" has one bucket for all teams. "each" has a bucket per team, and drips that reach a full bucket
 * are thrown away. "lend" sends those drips to teams that still want more.
 *
 * Every token refused to a team is a claim on one overflow token. A team "still wants more" while it has a claim
 * and its bucket has room.
 */

export type TeamId = 0 | 1 | 2;
export type Mode = 'shared' | 'each' | 'lend';
export type Demand = 'quiet' | 'normal' | 'surge';

export const IDS: TeamId[] = [0, 1, 2];
export const NAMES = ['A', 'B', 'C'] as const;
export const SHARES = [5, 3, 2] as const;
export const COST = 4;
/** A full bucket holds this many seconds of the team's share. */
export const DEPTH_SEC = 4;
export const DEPTHS = SHARES.map((s) => s * DEPTH_SEC);
export const POOL_DEPTH = DEPTHS.reduce((a, b) => a + b, 0);
export const DRIP_MS = 100;
export const FALL_MS = 600;
export const LEND_MS = 1000;
export const SPILL_MS = 600;
export const APPROACH_MS = 600;
export const LEAVE_MS = 800;
export const EASE_MS = 240;
/** What a team sends, as a multiple of its share. */
export const RATE: Record<Demand, number> = { quiet: 0.2, normal: 0.8, surge: 4 };
/** Whose drip comes next: an even 5 to 3 to 2 mix of the three nozzles. */
const PATTERN: TeamId[] = [0, 1, 0, 2, 0, 1, 0, 2, 1, 0];
/** Arrivals of a team are random, but never closer than this, so its requests do not overlap on screen. */
export const GAP_MS = 170;

/** A level that moves from `from` to `level`, starting at `at`. */
export interface Water {
  level: number;
  from: number;
  at: number;
}

export interface Team {
  demand: Demand;
  water: Water;
  /** Refused tokens that borrowed tokens have not covered yet. At most one bucket. */
  claim: number;
  refusedAt: number;
  /** Turn counter of the weighted round robin among borrowers. */
  credit: number;
  /** The regular slot of the next request, and the jittered time at which it starts. */
  slot: number;
  nextAt: number;
  sent: number;
  refused: number;
  refusedTokens: number;
  borrowed: number;
  lent: number;
}

/** A token in the air: falling from the tap, or in the channel from a full bucket to a borrower. */
export interface Drop {
  id: number;
  team: TeamId;
  /** Set when the drop is lent: the bucket it overflowed from. */
  lender: TeamId | null;
  from: number;
  at: number;
}

/** A token that is lost. It is only drawn. */
export interface Spill {
  id: number;
  /** The bucket it spilled from. Null: the shared bucket. */
  team: TeamId | null;
  from: number;
  at: number;
}

export interface Request {
  id: number;
  team: TeamId;
  from: number;
  /** When the bucket decides. */
  decide: number;
  ok: boolean | null;
  /** When the request leaves the picture. */
  at: number;
}

export interface World {
  t: number;
  mode: Mode;
  teams: Team[];
  pool: Water;
  drops: Drop[];
  spills: Spill[];
  requests: Request[];
  rng: number;
  nextId: number;
  dripAt: number;
  drips: number;
  /** Tokens in the buckets at the start. */
  banked: number;
  spent: number;
  thrown: number;
  lent: number;
}

export type Action = { type: 'demand'; team: TeamId; demand: Demand } | { type: 'mode'; mode: Mode };

function random(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

/** Time between two requests of a team. */
export const periodMs = (team: TeamId, demand: Demand) => Math.round((COST / (RATE[demand] * SHARES[team])) * 1000);

export function shown(b: Water, t: number): number {
  const p = Math.min(1, Math.max(0, (t - b.at) / EASE_MS));
  return b.from + (b.level - b.from) * p * (2 - p);
}

function pour(b: Water, delta: number, t: number) {
  b.from = shown(b, t);
  b.at = t;
  b.level += delta;
}

const water = (level: number): Water => ({ level, from: level, at: -EASE_MS });

function schedule(w: World, team: TeamId, slot: number) {
  const m = w.teams[team];
  m.slot = slot;
  m.nextAt = slot + Math.round(random(w) * (periodMs(team, m.demand) - GAP_MS));
}

export function create(seed: number, mode: Mode, demands: [Demand, Demand, Demand]): World {
  const w: World = {
    t: 0,
    mode,
    teams: IDS.map((i) => ({
      demand: demands[i],
      water: water(mode === 'shared' ? 0 : DEPTHS[i]),
      claim: 0,
      refusedAt: -Infinity,
      credit: 0,
      slot: 0,
      nextAt: 0,
      sent: 0,
      refused: 0,
      refusedTokens: 0,
      borrowed: 0,
      lent: 0,
    })),
    pool: water(mode === 'shared' ? POOL_DEPTH : 0),
    drops: [],
    spills: [],
    requests: [],
    rng: seed,
    nextId: 0,
    dripAt: DRIP_MS,
    drips: 0,
    banked: POOL_DEPTH,
    spent: 0,
    thrown: 0,
    lent: 0,
  };
  for (const i of IDS) schedule(w, i, 200 + i * 300);
  return w;
}

/** Tokens on their way into a bucket. */
const inbound = (w: World, team: TeamId) => w.drops.filter((d) => d.team === team).length;

export function wants(w: World, team: TeamId): boolean {
  const m = w.teams[team];
  return m.claim > 0 && m.water.level + inbound(w, team) < DEPTHS[team];
}

function spill(w: World, team: TeamId | null) {
  w.thrown++;
  w.spills.push({ id: w.nextId++, team, from: w.t, at: w.t + SPILL_MS });
}

/** One token overflows the full bucket of `from`. Lends it by weighted round robin, or throws it away. */
function overflow(w: World, from: TeamId) {
  const borrowers = w.mode === 'lend' ? IDS.filter((i) => i !== from && wants(w, i)) : [];
  for (const i of IDS) if (!borrowers.includes(i)) w.teams[i].credit = 0;
  if (!borrowers.length) return spill(w, from);
  let best = borrowers[0];
  for (const i of borrowers) {
    w.teams[i].credit += SHARES[i];
    if (w.teams[i].credit > w.teams[best].credit) best = i;
  }
  w.teams[best].credit -= borrowers.reduce<number>((sum, i) => sum + SHARES[i], 0);
  w.teams[best].claim--;
  w.teams[best].borrowed++;
  w.teams[from].lent++;
  w.lent++;
  w.drops.push({ id: w.nextId++, team: best, lender: from, from: w.t, at: w.t + LEND_MS });
}

function land(w: World, d: Drop) {
  w.drops = w.drops.filter((x) => x !== d);
  if (w.mode === 'shared') {
    if (w.pool.level < POOL_DEPTH) pour(w.pool, 1, w.t);
    else spill(w, null);
    return;
  }
  const b = w.teams[d.team].water;
  if (b.level < DEPTHS[d.team]) pour(b, 1, w.t);
  // A borrowed token is not lent twice.
  else if (d.lender !== null) spill(w, d.team);
  else overflow(w, d.team);
}

function decide(w: World, r: Request) {
  const m = w.teams[r.team];
  const b = w.mode === 'shared' ? w.pool : m.water;
  r.ok = b.level >= COST;
  if (r.ok) {
    pour(b, -COST, w.t);
    w.spent += COST;
    m.sent++;
  } else {
    m.refused++;
    m.refusedTokens += COST;
    m.refusedAt = w.t;
    m.claim = Math.min(DEPTHS[r.team], m.claim + COST);
  }
  r.at = w.t + LEAVE_MS;
}

const requestNext = (r: Request) => (r.ok === null ? r.decide : r.at);

function nextTime(w: World): number {
  let at = w.dripAt;
  for (const m of w.teams) at = Math.min(at, m.nextAt);
  for (const d of w.drops) at = Math.min(at, d.at);
  for (const s of w.spills) at = Math.min(at, s.at);
  for (const r of w.requests) at = Math.min(at, requestNext(r));
  return at;
}

/** Handles one thing that happens at time `w.t`. */
function step(w: World) {
  const t = w.t;
  const drop = w.drops.find((d) => d.at === t);
  if (drop) return land(w, drop);
  const request = w.requests.find((r) => requestNext(r) === t);
  if (request) {
    if (request.ok === null) decide(w, request);
    else w.requests = w.requests.filter((r) => r !== request);
    return;
  }
  const team = IDS.find((i) => w.teams[i].nextAt === t);
  if (team !== undefined) {
    w.requests.push({ id: w.nextId++, team, from: t, decide: t + APPROACH_MS, ok: null, at: t + APPROACH_MS });
    return schedule(w, team, w.teams[team].slot + periodMs(team, w.teams[team].demand));
  }
  if (w.dripAt === t) {
    const to = PATTERN[w.drips % PATTERN.length];
    w.drips++;
    w.drops.push({ id: w.nextId++, team: to, lender: null, from: t, at: t + FALL_MS });
    w.dripAt += DRIP_MS;
    return;
  }
  w.spills = w.spills.filter((s) => s.at !== t);
}

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const at = nextTime(w);
    if (at > until) break;
    w.t = at;
    step(w);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

/** The next time a bucket lets a request through or turns it away. */
export const nextEventAt = (w: World) => Math.min(...w.requests.filter((r) => r.ok === null).map((r) => r.decide), ...w.teams.map((m) => m.nextAt + APPROACH_MS));

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  if (a.type === 'demand') {
    const m = w.teams[a.team];
    if (m.demand === a.demand) return w;
    // Not earlier than one new period after the last slot, so that switching cannot add requests.
    const last = m.slot - periodMs(a.team, m.demand);
    m.demand = a.demand;
    m.claim = 0;
    schedule(w, a.team, Math.max(w.t + DRIP_MS, last + periodMs(a.team, a.demand)));
    return w;
  }
  if (a.mode === w.mode) return w;
  if (a.mode === 'shared' || w.mode === 'shared') for (const m of w.teams) m.claim = 0;
  if (a.mode === 'shared') {
    pour(w.pool, w.teams.reduce((sum, m) => sum + m.water.level, 0), w.t);
    for (const i of IDS) pour(w.teams[i].water, -w.teams[i].water.level, w.t);
  } else if (w.mode === 'shared') {
    const total = w.pool.level;
    const parts = IDS.map((i) => Math.floor((total * DEPTHS[i]) / POOL_DEPTH));
    let rest = total - parts.reduce((x, y) => x + y, 0);
    for (const i of IDS) {
      const more = Math.min(rest, DEPTHS[i] - parts[i]);
      parts[i] += more;
      rest -= more;
      pour(w.teams[i].water, parts[i], w.t);
    }
    pour(w.pool, -total, w.t);
  }
  w.mode = a.mode;
  return w;
}

export const inBuckets = (w: World) => w.pool.level + w.teams.reduce((sum, m) => sum + m.water.level, 0);
