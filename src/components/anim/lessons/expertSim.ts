/**
 * Expert parallelism: 4 GPUs, 8 experts, a few tokens that start on each GPU. One step is
 * move experts (if any), route, all-to-all out, work through each line, all-to-all back. Time is in milliseconds.
 * The return exchange is collective, so it starts when the longest line is done.
 */

export const GPUS = 4;
/** Tokens that start a step on each GPU. */
export const PER_GPU = 4;
/** Memory places for experts on one GPU. */
export const PLACES = 3;
export const EXPERTS = 'ABCDEFGH';
export const HOT = 2;
export const HOT_HOME = 1;
/** An expert changes memory place before the router starts, so the reader sees one thing at a time. */
export const MOVE_MS = 6;
export const ROUTE_MS = 8;
export const TRAVEL_MS = 10;
export const WORK_MS = 5;
/** Pause with all results at home, before the next step. */
export const HOLD_MS = 5;
export const KEPT = 6;
/** Delay per home place and per home GPU. Wide enough that few tokens overlap in the air. */
const STAGGER = [1.4, 0.3] as const;
/** Between two results that leave the same line. */
const RETURN_GAP = 0.7;
const FLIGHT_MS = TRAVEL_MS - (PER_GPU - 1) * STAGGER[0] - (GPUS - 1) * STAGGER[1];

/** Tokens per step that need each expert. The router picks which token gets which. */
const MIX = { even: [2, 2, 2, 2, 2, 2, 2, 2], hot: [2, 1, 7, 1, 1, 2, 1, 1] };

export type Places = (number | null)[][];
export interface Config {
  hot: boolean;
  places: Places;
}

export interface Token {
  id: number;
  home: number;
  slot: number;
  expert: number;
  gpu: number;
  /** Position in the line of that GPU. 0 is worked first. */
  place: number;
  leaveAt: number;
  arriveAt: number;
  workAt: number;
  doneAt: number;
  backAt: number;
  homeAt: number;
}

export interface Step {
  index: number;
  hot: boolean;
  start: number;
  /** The router starts. Later than `start` when an expert changes place first. */
  routeAt: number;
  leave: number;
  arrive: number;
  /** When the longest line is done. */
  workDone: number;
  end: number;
  /** Tokens in the line of each GPU. */
  lines: number[];
  tokens: Token[];
}

/** An expert that changed memory place when the current step started. `to` null: the copy was removed. */
export interface Glide {
  expert: number;
  from: [gpu: number, place: number];
  to: [gpu: number, place: number] | null;
}

export interface Done {
  index: number;
  ms: number;
  longest: number;
}

export interface World {
  t: number;
  rng: number;
  nextId: number;
  /** What the current step uses. */
  config: Config;
  /** What the next step will use. */
  want: Config;
  step: Step;
  glides: Glide[];
  history: Done[];
  sent: number;
  returned: number;
}

export type Action = { type: 'traffic'; hot: boolean } | { type: 'move'; expert: number; to: number } | { type: 'copy' } | { type: 'remove' };

export const gpuName = (g: number) => `GPU ${g + 1}`;

/** Mulberry32, with its state kept in the world. */
function random(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

/** GPUs that hold an expert. The first holder is the one that had it from the start, so it gets the odd token. */
export function holders(places: Places, expert: number): number[] {
  const all = places.flatMap((p, g) => (p.includes(expert) ? [g] : []));
  const origin = Math.floor(expert / 2);
  return all.sort((a, b) => Number(b === origin) - Number(a === origin) || a - b);
}

/** Length of each GPU's line for a config. */
export function linesOf({ hot, places }: Config): number[] {
  const lines = Array<number>(GPUS).fill(0);
  MIX[hot ? 'hot' : 'even'].forEach((n, expert) => {
    const at = holders(places, expert);
    for (let i = 0; i < n; i++) lines[at[i % at.length]]++;
  });
  return lines;
}

export const stepMsFor = (lines: number[]) => 2 * TRAVEL_MS + Math.max(...lines) * WORK_MS;
export const tokensFor = (hot: boolean, expert: number) => MIX[hot ? 'hot' : 'even'][expert];
/** The GPU that holds an extra copy of the hot expert, if any. */
export const copyOn = (c: Config): number | null => holders(c.places, HOT)[1] ?? null;
export const sameConfig = (a: Config, b: Config) => a.hot === b.hot && a.places.every((p, g) => p.every((e, i) => e === b.places[g][i]));

function glidesBetween(a: Places, b: Places): Glide[] {
  const out: Glide[] = [];
  const spots = (p: Places) => p.flatMap((row, g) => row.flatMap((e, i) => (e === null ? [] : [{ e, g, i }])));
  const had = spots(a);
  const has = spots(b);
  for (const n of has) {
    if (a[n.g][n.i] === n.e) continue;
    const src = had.find((o) => o.e === n.e);
    if (src) out.push({ expert: n.e, from: [src.g, src.i], to: [n.g, n.i] });
  }
  for (const o of had) if (!has.some((n) => n.e === o.e && n.g === o.g) && !out.some((x) => x.expert === o.e)) out.push({ expert: o.e, from: [o.g, o.i], to: null });
  return out;
}

function plan(w: World, start: number) {
  w.glides = glidesBetween(w.config.places, w.want.places);
  w.config = structuredClone(w.want);
  const { hot, places } = w.config;
  const deck = MIX[hot ? 'hot' : 'even'].flatMap((n, expert) => Array<number>(n).fill(expert));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random(w) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const routeAt = start + (w.glides.length ? MOVE_MS : 0);
  const leave = routeAt + ROUTE_MS;
  const arrive = leave + TRAVEL_MS;
  const lines = Array<number>(GPUS).fill(0);
  const seen = Array<number>(EXPERTS.length).fill(0);
  const tokens: Token[] = [];
  // Slot first, then home: this is also the order of departure, so a line fills from its front.
  for (let slot = 0; slot < PER_GPU; slot++) {
    for (let home = 0; home < GPUS; home++) {
      const expert = deck[home * PER_GPU + slot];
      const at = holders(places, expert);
      const gpu = at[seen[expert]++ % at.length];
      const place = lines[gpu]++;
      const workAt = arrive + place * WORK_MS;
      const leaveAt = leave + slot * STAGGER[0] + home * STAGGER[1];
      tokens.push({ id: w.nextId++, home, slot, expert, gpu, place, leaveAt, arriveAt: leaveAt + FLIGHT_MS, workAt, doneAt: workAt + WORK_MS, backAt: 0, homeAt: 0 });
    }
  }
  const workDone = arrive + Math.max(...lines) * WORK_MS;
  for (const t of tokens) {
    // The end of the line leaves first, so no result passes through another one.
    t.backAt = workDone + (lines[t.gpu] - 1 - t.place) * RETURN_GAP;
    t.homeAt = t.backAt + FLIGHT_MS;
  }
  w.sent += tokens.length;
  w.step = { index: (w.step?.index ?? 0) + 1, hot, start, routeAt, leave, arrive, workDone, end: workDone + TRAVEL_MS, lines, tokens };
}

export const defaultPlaces = (): Places => Array.from({ length: GPUS }, (_, g) => [g * 2, g * 2 + 1, null]);

export function createWorld(seed: number, hot = false): World {
  const config: Config = { hot, places: defaultPlaces() };
  const w = { t: 0, rng: seed, nextId: 0, config, want: structuredClone(config), glides: [], history: [], sent: 0, returned: 0 } as unknown as World;
  plan(w, 0);
  return w;
}

/** Every moment at which something starts or ends, in the current step. */
function moments({ step: s }: World): number[] {
  return [s.routeAt, s.leave, s.arrive, ...s.lines.map((n) => s.arrive + n * WORK_MS), s.workDone, s.end, s.end + HOLD_MS];
}

export const nextEventAt = (w: World) => Math.min(...moments(w).filter((x) => x > w.t));

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const at = nextEventAt(w);
    if (at > until) break;
    w.t = at;
    if (at === w.step.end) {
      w.returned += w.step.tokens.length;
      w.history = [...w.history, { index: w.step.index, ms: w.step.end - w.step.leave, longest: Math.max(...w.step.lines) }].slice(-KEPT);
    } else if (at === w.step.end + HOLD_MS) plan(w, at);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = Math.max(w.t, until);
  return w;
}

const freePlace = (p: Places, g: number) => p[g].indexOf(null);

/** A change waits for the next step: a step in flight keeps its routing. */
export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  const { places } = w.want;
  if (a.type === 'traffic') w.want.hot = a.hot;
  else if (a.type === 'move') {
    const src = holders(places, a.expert)[0];
    const to = freePlace(places, a.to);
    if (to >= 0 && !places[a.to].includes(a.expert)) {
      places[src][places[src].indexOf(a.expert)] = null;
      places[a.to][to] = a.expert;
    }
  } else if (a.type === 'copy') {
    if (copyOn(w.want) !== null) return w;
    const load = linesOf({ hot: true, places });
    const to = load
      .map((n, g) => ({ n, g }))
      .filter((x) => !places[x.g].includes(HOT) && freePlace(places, x.g) >= 0)
      .sort((x, y) => x.n - y.n)[0];
    if (to) places[to.g][freePlace(places, to.g)] = HOT;
  } else {
    const g = copyOn(w.want);
    if (g !== null) places[g][places[g].indexOf(HOT)] = null;
  }
  return w;
}
