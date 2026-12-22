import type { Beat, Scene } from '../sim.ts';
import { act, create, IDLE_MS, LONG_WAIT, run, SHORT_WAIT, settled, winAt, windowOf, type Action, type Planned, type SourceSpec, type World } from './watermarkSim.ts';

export const SEED = 7;
/** No scene beat may need more simulated time than this. scripts/test-watermark-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 36_000;

const S = 1000;
const events = (list: [number, number][]): Planned[] => list.map(([stamp, at]) => ({ stamp: stamp * S, at: at * S }));

/** One stream. The events stamped 8 and 9 are slow and arrive after the one stamped 11. */
export const STREAM = events([
  [1, 2], [3, 4.5], [6, 7], [8, 15], [9, 13.5], [11, 12], [13, 16.5], [16, 18],
  [19, 23], [22, 23.8], [24, 25.5], [27, 28.5], [31, 32.5], [34, 35.5],
]);
const phones = (plan: Planned[]): SourceSpec => ({ name: 'Phones', plan, every: 3 * S });
/** The same stream, plus one click from a phone that was offline until second 19. */
export const WITH_OFFLINE: Planned[] = [...STREAM, { stamp: 7 * S, sent: 19 * S, at: 20.5 * S }].sort((a, b) => a.stamp - b.stamp);

/** Two sources that take turns, so each one sends every 4 seconds. */
const every4 = (first: number) => events(Array.from({ length: 10 }, (_, i): [number, number] => [first + 4 * i, first + 4 * i + 1]));
const pair = (): SourceSpec[] => [
  { name: 'Source A', plan: every4(1), every: 4 * S },
  { name: 'Source B', plan: every4(3), every: 4 * S },
];

const sec = (ms: number) => `${Math.round((ms / S) * 10) / 10} s`;
/** The watermark as a whole second. Flink's own value is 1 ms lower. */
export const mark = (ms: number) => (ms + 1 < 0 ? 'none' : `${Math.round((ms + 1) / 100) / 10} s`);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const count = (w: World, i: number) => winAt(w, i)?.chips.length ?? 0;
/** How many events of the stream carry a stamp in window `i`. */
const happened = (i: number) => STREAM.filter((e) => windowOf(e.stamp) === i).length;
const closed = (w: World, i: number) => winAt(w, i)?.closedAt != null;
const closedAt = (w: World, i: number) => winAt(w, i)?.closedAt ?? 0;
const got = (w: World, stamp: number) => w.recent.some((c) => c.stamp === stamp * S);
/** A closed window, and what it lacks because B still holds it. */
const report = (w: World, i: number) => {
  const held = w.sources[1].queue.filter((stamp) => windowOf(stamp) === i).length;
  const name = `The window from ${i * 10} to ${i * 10 + 10} s closed with ${count(w, i)}`;
  return held ? `${name}: it lacks ${plural(held, 'event')} that B still holds.` : `${name}, which is complete.`;
};

type B = Beat<World, Action>;

const naive: B[] = [
  {
    watch: () => 'A window is a bucket for 10 seconds. Each event shows the second it happened, but this job picks the bucket by the second it arrives. Will the first count be right?',
    done: (w) => closed(w, 0) && settled(w),
    saw: (w) => `The job clock reached 10 s and the first window gave ${count(w, 0)}. The events stamped 8 and 9 happened in that window too, but they are still on the way.`,
  },
  {
    watch: () => 'Watch where the events stamped 8 and 9 land.',
    done: (w) => closed(w, 1) && settled(w),
    saw: (w) => `They landed in the second window. It gave ${count(w, 1)}, but only ${happened(1)} events happened from 10 to 20 s. The first gave ${count(w, 0)} where ${happened(0)} happened. Run it again with other delays and you get other numbers.`,
  },
];

const marked: B[] = [
  {
    watch: () => 'Now the stamp picks the bucket. The line is the watermark: the newest stamp seen, minus a wait of 3 s. It says "I think I have seen everything up to here".',
    done: (w) => got(w, 11) && settled(w),
    saw: (w) => `The event stamped 11 moved the watermark to ${mark(w.wm)}. The line has not reached 10 s, so the first window stays open for events that are still on the way.`,
  },
  {
    watch: () => 'The events stamped 9 and 8 arrive after 11. Are they too late?',
    done: (w) => closed(w, 0) && settled(w),
    saw: (w) => `No. Their window was still open, so they count. Then the event stamped 13 pushed the watermark to ${mark(w.wm)}. The first window closed and gave ${count(w, 0)}, which is right.`,
  },
  {
    watch: () => 'The line moves only when a newer stamp arrives. It never moves back.',
    done: (w) => closed(w, 1) && settled(w),
    saw: (w) => `The second window gave ${count(w, 1)}, also right. The price is delay: it covers stamps up to 20 s, but its result came at ${sec(closedAt(w, 1))} on the job clock.`,
  },
];

const late: B[] = [
  {
    watch: () => 'A phone lost its signal. It holds a click stamped 7 s and sends it when the signal returns. The job waits 3 s, as before.',
    done: (w) => w.lateCount > 0 && settled(w),
    saw: (w) => `Missed. The first window had closed at ${sec(closedAt(w, 0))} with ${count(w, 0)}. The click arrived at ${sec(w.late[0].at)}, so the job dropped it. The right count was ${count(w, 0) + 1}.`,
  },
  {
    watch: () => `Same events, replayed from the start. This time the job waits ${sec(LONG_WAIT)}. Watch when the first window closes.`,
    act: () => [{ type: 'replay', wait: LONG_WAIT }],
    done: (w) => closed(w, 0) && settled(w),
    saw: (w) =>
      `Now the click counts: the window gave ${count(w, 0)}. But the result came at ${sec(closedAt(w, 0))}, not at ${sec(w.before!.closedAt)}. A longer wait catches more events and makes every result later. No wait catches all of them.`,
  },
];

const quiet: B[] = [
  {
    watch: () => 'Two sources feed one job. Each has its own watermark, and the job takes the lower one. Source B now gets stuck: its events pile up and do not arrive.',
    act: () => [{ type: 'hold', src: 1, on: true }],
    done: (w) => (w.sources[0].maxStamp ?? 0) >= 25 * S && settled(w),
    saw: (w) =>
      `Source A has reached ${sec(w.sources[0].maxStamp!)}, but B stopped at ${sec(w.sources[1].maxStamp!)}. So the watermark stays at ${mark(w.wm)}, and no window closes, although A's events are all here.`,
  },
  {
    watch: (start) =>
      `Turn on idle detection: a source with no event for ${sec(IDLE_MS)} is idle, and the job stops waiting for it. B has sent nothing for ${sec(Math.floor((start.t - start.sources[1].lastAt) / S) * S)}, so it turns idle at once. Watch the line.`,
    act: () => [{ type: 'idleness', on: true }],
    done: (w, start) => closed(w, 1) && w.t >= start.t + 6 * S && settled(w),
    saw: (w) => `B is idle, so only A moves the watermark, now at ${mark(w.wm)}. ${report(w, 0)} ${report(w, 1)}`,
  },
  {
    watch: () => 'Source B was only stuck. It recovers and sends everything it held.',
    act: () => [{ type: 'hold', src: 1, on: false }],
    done: (w, start) => w.t >= Math.max(start.t + 5 * S, w.sources[1].freeAt) && settled(w),
    saw: (w) => `${plural(w.lateCount, 'event')} from B came after ${w.lateCount === 1 ? 'its window' : 'their windows'} closed and ${w.lateCount === 1 ? 'was' : 'were'} dropped. Idle detection keeps results moving. It suits a source with nothing to send, not one that is only behind.`,
  },
];

export const SCENES: Scene<World, Action>[] = [
  { id: 'clock', label: 'Arrival time', takeOver: false, setup: () => create([phones(STREAM)], { mode: 'clock', seed: SEED }), beats: naive },
  { id: 'mark', label: 'Watermark', takeOver: false, setup: () => create([phones(STREAM)], { seed: SEED }), beats: marked },
  { id: 'late', label: 'A late event', takeOver: false, setup: () => create([phones(WITH_OFFLINE)], { seed: SEED }), beats: late },
  { id: 'quiet', label: 'A stuck source', setup: () => run(create(pair(), { seed: SEED }), 9.5 * S), beats: quiet },
];

/** The player only knows one `act`, so the two actions that start a new job are handled here. */
export function sceneAct(w: World, a: Action): World {
  if (a.type === 'wait') {
    if (a.ms === w.wait) return w;
    // The wait is part of the job, so a new wait is a new job. The switches stay as they are.
    let fresh = freeWorld(a.ms);
    if (w.idleness) fresh = act(fresh, { type: 'idleness', on: true });
    return w.sources[1]?.held ? act(fresh, { type: 'hold', src: 1, on: true }) : fresh;
  }
  if (a.type !== 'replay') return act(w, a);
  const first = winAt(w, 0);
  const fresh = create([phones(WITH_OFFLINE)], { wait: a.wait, seed: SEED });
  fresh.before = first?.closedAt != null ? { closedAt: first.closedAt } : null;
  return fresh;
}

/** Free play starts, and restarts, late enough for the short wait to have closed windows. */
export const freeWorld = (wait = SHORT_WAIT) => run(create(pair(), { wait, seed: SEED }), 34 * S);

export function describe(w: World): string {
  const [, b] = w.sources;
  const missed = w.lateCount ? ` Missed so far: ${w.lateCount}.` : '';
  if (!b.held && w.t < b.freeAt) {
    const fate = b.lost
      ? 'The watermark moved on without B, because B was marked idle. Events for closed windows are missed.'
      : 'The watermark waited for B, so they all count.';
    return `Source B is back, and its held events are arriving in order. ${fate}${missed}`;
  }
  if (b.held && !b.idle) return `Source B is stuck, so the watermark stays at ${mark(w.wm)} while A moves on. Turn on idle detection, or let B go.${missed}`;
  if (b.held) return `Source B is stuck and marked idle. Only A moves the watermark now, at ${mark(w.wm)}. Let B go and see what happens to its old events.${missed}`;
  const restart = ' A new wait restarts the job, because the wait is part of the job.';
  if (w.wait === LONG_WAIT) return `The job waits ${sec(LONG_WAIT)}: windows close late, and an old event still finds its window open. Send one and see.${restart}${missed}`;
  return `The job waits ${sec(SHORT_WAIT)}: windows close soon. Send an old event and watch it miss, then try the long wait.${restart}${missed}`;
}
