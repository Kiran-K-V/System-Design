import type { Beat, Scene } from '../sim.ts';
import { count, FRESH_PER_SEC, healthy, herd, HERD, inTime, queued, run, steady, working, type Action, type Lane, type World } from './retrySim.ts';

export const SEED = 3;
/** No scene beat may need more simulated time than this. scripts/test-retry-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 8000;

const world = (...lanes: Lane[]): World => ({ t: 0, lanes });
const warm = (w: World) => run(w, 1500);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Every client that is still trying has made `calls` calls and got the answers. */
const waveOver = (l: Lane, calls: number) => l.requests.every((r) => r.state === 'ok' || r.state === 'failed' || (r.state === 'waiting' && r.made >= calls));
const left = (l: Lane) => HERD - count(l, 'ok');
const ghosts = (l: Lane) => queued(l).filter((c) => c.abandoned).length;

interface LaneBeat {
  watch: (lanes: Lane[]) => string;
  act?: () => Action[];
  done: (lanes: Lane[], t: number, t0: number) => boolean;
  saw: (lanes: Lane[], t: number, t0: number) => string;
}
/** Scene text reads lanes and times, so this adapts it to the player's beat shape. */
const onLanes = (beats: LaneBeat[]): Beat<World, Action>[] =>
  beats.map((b) => ({
    watch: (s) => b.watch(s.lanes),
    act: b.act,
    done: (w, s) => b.done(w.lanes, w.t, s.t),
    saw: (w, s) => b.saw(w.lanes, w.t, s.t),
  }));

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'step',
    takeOver: false,
    label: 'Retry in step',
    setup: () => world(herd('Backoff, no jitter', 'expo', SEED)),
    beats: onLanes([
      {
        watch: () => `${HERD} clients call a server while it restarts, so all their calls fail together. The server is back a moment later. Every client waits 200 ms and tries again.`,
        done: ([l]) => waveOver(l, 2),
        saw: ([l]) => `All ${HERD} retries arrived at the same moment. The queue has only 6 places, so ${left(l)} calls were rejected. ${count(l, 'ok')} clients got an answer.`,
      },
      {
        watch: ([l]) => `The ${left(l)} rejected clients now wait twice as long. Look at the server while they wait.`,
        done: ([l]) => waveOver(l, 3),
        saw: ([l]) => `The server had nothing to do, and then all of them came at once again. ${left(l)} are still without an answer. Backoff moved the wave to a later time. It did not make the wave flat.`,
      },
      {
        watch: () => 'The waits keep doubling. The remaining clients still move as one group.',
        done: ([l]) => l.finishedAt !== null,
        saw: ([l]) => `The last client got its answer after ${seconds(l.finishedAt!)}. The server was idle for most of that time.`,
      },
    ]),
  },
  {
    id: 'jitter',
    takeOver: false,
    label: 'Add jitter',
    setup: () => world(herd('Backoff, no jitter', 'expo', SEED), herd('Backoff with full jitter', 'full', SEED)),
    beats: onLanes([
      {
        watch: () => 'The same failure, twice. Above, every client waits exactly 200 ms. Below, each client waits a random time between 0 and 200 ms.',
        done: ([a]) => waveOver(a, 2),
        saw: ([a, b]) => `Above, one wave hit the server. Below, the same clients arrived spread out, so the server could work through them. Answers so far: ${count(a, 'ok')} above, ${count(b, 'ok')} below.`,
      },
      {
        watch: () => 'Which group finishes first?',
        done: ([, b]) => b.finishedAt !== null,
        saw: ([a, b]) => `With jitter, all ${HERD} clients have an answer after ${seconds(b.finishedAt!)}. Above, ${left(a)} clients still wait. The server is the same. Only the timing of the calls differs.`,
      },
      {
        watch: () => 'The group without jitter still has waves to go.',
        done: ([a]) => a.finishedAt !== null,
        saw: ([a, b]) => `Without jitter: ${seconds(a.finishedAt!)} and ${a.totalCalls} calls. With jitter: ${seconds(b.finishedAt!)} and ${b.totalCalls} calls.`,
      },
    ]),
  },
  {
    id: 'storm',
    label: 'A storm that stays',
    setup: () => warm(world(steady('Up to 3 calls per request', 'full', false, SEED))),
    beats: onLanes([
      {
        watch: () => `Normal traffic now: ${FRESH_PER_SEC} new requests per second, and the server can finish 40. A client gives up on a call after 300 ms and retries, with full jitter. Now the server freezes for one second.`,
        act: () => [{ type: 'freeze' }],
        done: ([l]) => l.trouble === null,
        saw: ([l]) => `The freeze is over, but ${queued(l).length + (working(l) ? 1 : 0)} calls are at the server. The hollow ones are calls whose client already gave up. The server cannot know that, so it will do their work anyway.`,
      },
      {
        watch: () => 'The server is healthy and works at full speed. New traffic is still below its limit. Does the system recover?',
        done: (_, t, t0) => t > t0 + 2500,
        saw: ([l], t) => `No. The server never rests, but ${inTime(l, t)} answers arrived in time in the last second. Each call waits too long, times out, and is sent again. The cause is gone. The retries alone keep the server down, and jitter does not stop that.`,
      },
    ]),
  },
  {
    id: 'budget',
    takeOver: false,
    label: 'Retry budget',
    setup: () => warm(world(steady('No budget', 'full', false, SEED), steady('Budget: 1 retry per 10 requests', 'full', true, SEED))),
    beats: onLanes([
      {
        watch: () => 'The same traffic, twice. Below, retries are allowed only up to 10% of new requests. Both servers freeze for one second.',
        act: () => [{ type: 'freeze' }],
        done: ([a]) => a.trouble === null,
        saw: ([a, b]) => `Both queues filled up, and most of the waiting calls are abandoned: ${ghosts(a)} above, ${ghosts(b)} below. The difference is what the clients do next.`,
      },
      {
        watch: () => 'Watch the bars. They show how many calls reach each server.',
        done: ([, b], t) => healthy(b, t),
        saw: ([a, b], t, t0) => `With the budget, the server caught up ${seconds(t - t0)} after the freeze ended. It now gives ${inTime(b, t)} answers in time per second. Without it: ${inTime(a, t)}. The budget let some requests fail at once, and that gave the server room to recover.`,
      },
    ]),
  },
];

export const freeWorld = () => warm(world(steady('Up to 3 calls per request', 'full', false, SEED)));

/** One plain sentence on how the free-play server is doing. */
export function describe({ lanes: [l], t }: World): string {
  if (l.trouble) return 'The server is frozen. Calls pile up in the queue, and clients start to give up.';
  if (healthy(l, t)) return `Healthy: ${inTime(l, t)} answers in time per second. Freeze the server and see if it recovers.`;
  if (inTime(l, t) < FRESH_PER_SEC / 4) return `Retry storm: only ${inTime(l, t)} answers in time per second, although the server works at full speed. Change the wait policy, or turn on the budget.`;
  return `Between the two states: ${inTime(l, t)} answers in time per second, ${queued(l).length} calls in the queue.`;
}
