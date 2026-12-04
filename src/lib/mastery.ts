// Client-only store for lesson progress, activity, and self-explanations.
// Read localStorage only from effects or handlers, never during render, to keep SSR hydration stable.

export type Confidence = 'sure' | 'think' | 'guess';

/** [points if right, points if wrong]. Each level beats the one below it only when p(right) > 0.5. */
export const POINTS: Record<Confidence, [number, number]> = {
  sure: [3, -2],
  think: [2, -1],
  guess: [1, 0],
};

type Explain = Record<string, { text: string; at: number }>;

const DAY = 86_400_000;
const EVENT = 'sd-mastery';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  dispatchEvent(new Event(EVENT));
}

const loadExplain = () => read<Explain>('sd-explain', {});
export const loadDone = () => read<string[]>('sd-progress', []);

const ACTIVITY_DAYS = 200;

/** Local calendar day as YYYY-MM-DD. */
export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const loadActivity = () => read<string[]>('sd-activity', []);

/** Log one activity for today (a lesson marked complete or a quiz answer). One ISO date per event, last 200 days kept. */
export function recordActivity(now = new Date()) {
  const cutoff = isoDay(new Date(now.getTime() - ACTIVITY_DAYS * DAY));
  const days = loadActivity().filter((d) => d >= cutoff);
  days.push(isoDay(now));
  write('sd-activity', days);
}

export function saveExplain(id: string, text: string) {
  const all = loadExplain();
  all[id] = { text, at: Date.now() };
  write('sd-explain', all);
}

/** Review gaps in days. A missed drill is due again after 1 day, then 3, then 7, then it is done. */
const DRILL_GAPS = [1, 3, 7] as const;

export interface DrillRecord {
  /** Time of the last recorded attempt. */
  last: number;
  /** Whether that attempt was fully right. */
  right: boolean;
  /** Confidence behind the attempt: the one on the first wrong step, or the weakest when all were right. */
  confidence: Confidence | null;
  /** When the drill is due again. null: nothing to review. */
  due: number | null;
  /** 0 to 2: next gap is DRILL_GAPS[box]. 3: done. */
  box: 0 | 1 | 2 | 3;
}

export const loadDrills = () => read<Record<string, DrillRecord>>('sd-drills', {});

/**
 * Save the first attempt at a drill in this visit. Retries are not recorded, so an instant retry cannot pass a review.
 * A miss or a guess puts the drill on the review ladder at 1 day. A right answer on a drill that is on the ladder
 * climbs one rung (3 days, then 7, then done). A right answer on a drill that is not on the ladder stays off it.
 */
export function recordDrill(id: string, right: boolean, confidence: Confidence | null, now = Date.now()) {
  const all = loadDrills();
  const prev = all[id];
  const pending = prev !== undefined && prev.due !== null;
  let box: DrillRecord['box'];
  if (!right || confidence === 'guess') box = 0;
  else box = pending ? (Math.min(prev.box + 1, 3) as DrillRecord['box']) : 3;
  all[id] = { last: now, right, confidence, box, due: box === 3 ? null : now + DRILL_GAPS[box] * DAY };
  write('sd-drills', all);
}

/** Ids of drills whose review time has come, most overdue first. */
export function dueDrills(now = Date.now()): string[] {
  return Object.entries(loadDrills())
    .filter(([, r]) => r.due !== null && r.due <= now)
    .sort((a, b) => a[1].due! - b[1].due!)
    .map(([id]) => id);
}

/** Deterministic permutation of 0..n-1 from a string seed (mulberry32 + Fisher-Yates). */
export function seededOrder(n: number, seed: string): number[] {
  let h = 1779033703;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let s = h >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** Options that point at each other ("both of the above") must keep their authored order. */
export const canShuffle = (options: string[]) =>
  !options.some((o) => /\b(above|below|both|none of|all of|previous)\b/i.test(o));
