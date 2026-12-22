import type { Beat, Scene } from '../sim.ts';
import { act, inTime, lane, LOW_LIMIT, QUEUE_LIMIT, queued, run, TIMEOUT_MS, WINDOW_MS, type Action, type Lane, type World } from './shedSim.ts';

export const SEED = 4;
/** No scene beat may need more simulated time than this. scripts/test-shed-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 12_000;

const world = (...lanes: Lane[]): World => ({ t: 0, lanes });
export const warm = (w: World) => run(w, 3000);
const overloaded = (w: World, ms: number) => {
  const x = act(w, { type: 'overload', on: true });
  return run(x, x.t + ms);
};

const ghosts = (l: Lane) => queued(l).filter((c) => c.gone).length;
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const score = (l: Lane, t: number, high: boolean) => {
  const { ok, all } = inTime(l, t, high);
  return `${ok} of ${all}`;
};
/** Few high-priority calls are still answered in time: a quarter or less. */
export const fallen = (l: Lane, t: number) => {
  const { ok, all } = inTime(l, t, true);
  return all >= 3 && ok * 4 <= all;
};
const ENDED = `Of the calls that ended in the last ${WINDOW_MS / 1000} s`;
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Calls are back to normal: the queue is short and nobody in it has given up. */
export const caughtUp = (l: Lane) => queued(l).length <= LOW_LIMIT && ghosts(l) === 0;

interface LaneBeat {
  watch: (lanes: Lane[]) => string;
  act?: () => Action[];
  done: (lanes: Lane[], t: number, t0: number, start: Lane[]) => boolean;
  saw: (lanes: Lane[], t: number, t0: number, start: Lane[]) => string;
}
/** Scene text reads lanes and times, so this adapts it to the player's beat shape. */
const onLanes = (beats: LaneBeat[]): Beat<World, Action>[] =>
  beats.map((b) => ({
    watch: (s) => b.watch(s.lanes),
    act: b.act,
    done: (w, s) => b.done(w.lanes, w.t, s.t, s.lanes),
    saw: (w, s) => b.saw(w.lanes, w.t, s.t, s.lanes),
  }));

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'all',
    label: 'Accept until full',
    setup: () => warm(world(lane(SEED, false))),
    beats: onLanes([
      {
        watch: () => `One server, one worker, one queue. Diamonds are high-priority calls, circles are low. A caller gives up after ${secs(TIMEOUT_MS)}. Now far more low-priority calls arrive. Watch the high-priority score.`,
        act: () => [{ type: 'overload', on: true }],
        done: ([l], t) => fallen(l, t) && ghosts(l) >= 3,
        saw: ([l], t) => `${ENDED}, high priority: ${score(l, t, true)} answered in time. The server took every call, and ${queued(l).length} now wait. A new call waits behind them all, longer than its caller will. Hollow calls have callers who already gave up.`,
      },
      {
        watch: () => `The worker is busy all the time, and the queue holds at most ${QUEUE_LIMIT} calls. What happens when it is full?`,
        done: ([l], t, t0, [a]) => t >= t0 + 2000 && l.totals.high.refused > a.totals.high.refused,
        saw: ([l], _, __, [a]) => `The queue is full, so the server now refuses calls anyway, late and without looking at priority. ${n(l.totals.high.refused - a.totals.high.refused, 'high-priority call was', 'high-priority calls were')} turned away here. The worker never rests, but it works for callers who have left.`,
      },
    ]),
  },
  {
    id: 'shed',
    takeOver: false,
    label: 'Refuse early',
    setup: () => warm(world(lane(SEED, false), lane(SEED, true))),
    beats: onLanes([
      {
        watch: () => `The same calls go to two servers. The lower one refuses a low-priority call if ${LOW_LIMIT} calls already wait. High-priority calls may still join, so more than ${LOW_LIMIT} can wait. The overload starts now.`,
        act: () => [{ type: 'overload', on: true }],
        done: ([a, b], t, _, [, b0]) => fallen(a, t) && b.totals.low.refused - b0.totals.low.refused >= 6,
        saw: ([a, b], t) => `High priority in time: ${score(a, t, true)} above, ${score(b, t, true)} below. Above, ${queued(a).length} calls wait. Below, ${queued(b).length} wait. A refused call takes no place and no worker time, and its caller learns at once.`,
      },
      {
        watch: () => 'Same worker speed, same calls. Keep comparing the scores under each queue.',
        done: (_, t, t0) => t >= t0 + WINDOW_MS + 500,
        saw: ([a, b], t) => `${ENDED}, high priority in time: ${score(a, t, true)} above, ${score(b, t, true)} below. Low priority below: ${score(b, t, false)}. The lower server gives up some calls on purpose, so the important ones finish.`,
      },
    ]),
  },
  {
    id: 'after',
    takeOver: false,
    label: 'After the spike',
    setup: () => overloaded(warm(world(lane(SEED, false), lane(SEED, true))), 4300),
    beats: onLanes([
      {
        watch: () => 'The overload has run for a few seconds. Now it ends, and both servers get normal traffic. Which one recovers first?',
        act: () => [{ type: 'overload', on: false }],
        done: ([, b], t, t0) => t >= t0 + 2500 && caughtUp(b),
        saw: ([a]) => `The lower queue is short again. The upper one still holds ${n(queued(a).length, 'call')}, ${ghosts(a)} of them from callers who gave up. New calls must wait behind all of that dead work.`,
      },
      {
        watch: () => 'The upper server still has to work through its queue.',
        done: ([a]) => caughtUp(a),
        saw: ([a], t) => `Only now, ${secs(t - a.calmAt)} after the spike ended, is the upper queue short again. Its score still includes calls that waited in the jam. A long queue keeps hurting after the cause is gone.`,
      },
    ]),
  },
];

export const freeWorld = () => warm(world(lane(SEED, true)));

/** One or two plain sentences on the free-play server. */
export function describe({ lanes: [l], t }: World): string {
  const high = inTime(l, t, true);
  const good = high.ok >= high.all - 1;
  const now = `of the high-priority calls that just ended, ${score(l, t, true)} were in time`;
  if (l.overload) {
    if (l.shed) return good ? `Overload, with shedding: ${now}. Low priority pays for it. Turn shedding off and watch the queue.` : 'Shedding is on. The queue still holds old calls, and it takes a moment to clear them.';
    if (queued(l).length >= QUEUE_LIMIT - 1) return `Overload, no shedding: the queue is full, so new calls are refused whatever their priority. Turn shedding on.`;
    return good ? 'Overload, no shedding: the queue is growing. Watch what happens to the high-priority calls.' : `Overload, no shedding: ${queued(l).length} calls wait, and ${now}. Turn shedding on.`;
  }
  if (!caughtUp(l)) return `Normal traffic again, but ${n(queued(l).length, 'call still waits', 'calls still wait')} from the spike.`;
  return 'Normal traffic: the worker keeps up. Start the overload and see which calls get through.';
}
