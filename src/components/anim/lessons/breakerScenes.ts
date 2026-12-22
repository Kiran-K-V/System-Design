import type { Scene } from '../sim.ts';
import { act, busy, NET_MS, RESET_MS, run, start, THREADS, THRESHOLD, TIMEOUT_MS, waiting, type Action, type Totals, type World } from './breakerSim.ts';

export const SEED = 7;
/** No scene beat may need more simulated time than this. scripts/test-breaker-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 9000;

const WARM_MS = 2000;
export const warm = (seed: number, on: boolean) => run(start(seed, on), WARM_MS);

/** The breaker has opened on a hung dependency, and the calls made before that have timed out. */
export const openOnHang = (seed: number) => {
  const w = run(act(warm(seed, true), { type: 'hang' }), Infinity, (x) => x.breaker.state === 'open');
  return run(w, Infinity, (x) => waiting(x) === 0);
};

const since = (w: World, s: World, key: keyof Totals) => w.totals[key] - s.totals[key];
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const secs = (ms: number) => `${ms / 1000} s`;

/** How the square requests of a stretch fared: `failed` found no thread, `taken` got one. */
function squares(failed: number, taken: number): string {
  if (!taken) return `${failed === 1 ? 'The one square request' : `All ${failed} square requests`} failed for lack of a free thread.`;
  return `${failed} of ${failed + taken} square requests failed for lack of a free thread. ${taken === 1 ? 'The other one got a thread' : 'The others got a thread'} just after one came free.`;
}

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'none',
    label: 'No breaker',
    setup: () => warm(SEED, false),
    beats: [
      {
        watch: () => `The caller has ${THREADS} threads. A round request calls the dependency. A square one needs only the caller. Each holds a thread until it has its answer.`,
        done: (w, s) => w.t >= s.t + 2500,
        saw: (w, s) => `All is well: ${n(since(w, s, 'depOk') + since(w, s, 'ownOk'), 'request')} answered, and threads come free as fast as they are taken.`,
      },
      {
        watch: () => `Now the dependency hangs: it takes calls and never answers. The caller gives each call ${secs(TIMEOUT_MS)}. Watch the threads.`,
        act: () => [{ type: 'hang' }],
        done: (w, s) => busy(w) === THREADS && w.t >= s.t + 1800,
        saw: (w) => `All ${THREADS} threads are taken, ${waiting(w) === THREADS ? 'all of them' : `${waiting(w)} of them`} by calls that will get no answer. A healthy call held its thread for well under a second. A hung one holds it for the full ${secs(TIMEOUT_MS)}.`,
      },
      {
        watch: () => 'Follow the square requests. They never call the dependency. What happens to them now?',
        done: (w, s) => since(w, s, 'ownNoThread') >= 4 && since(w, s, 'timeout') >= 4,
        saw: (w, s) => `${squares(since(w, s, 'ownNoThread'), since(w, s, 'ownTaken'))} Timeouts free threads, and new hung calls take them again. One sick dependency has made the whole caller sick.`,
      },
    ],
  },
  {
    id: 'breaker',
    label: 'Add a breaker',
    setup: () => warm(SEED, true),
    beats: [
      {
        watch: () => `The switch on the wire is the breaker. It counts failures in a row and opens at ${THRESHOLD}. First, the dependency fails just one call.`,
        act: () => [{ type: 'blip' }],
        done: (w, s) => since(w, s, 'error') > 0 && w.breaker.failures === 0 && w.t >= s.t + 2000,
        saw: (w) => `The count went to 1, and the next success set it back to 0. The breaker stays ${w.breaker.state}. A lone failure never adds up to a trip.`,
      },
      {
        watch: () => `Now the dependency hangs. Watch the failure count. Nothing counts as a failure until the first ${secs(TIMEOUT_MS)} timeout.`,
        act: () => [{ type: 'hang' }],
        done: (w) => w.breaker.state === 'open',
        saw: (w) => `Each hung call timed out after ${secs(TIMEOUT_MS)}. ${THRESHOLD} failures in a row, so the breaker opened. ${waiting(w) ? `${n(waiting(w), 'call')} sent earlier still ${waiting(w) === 1 ? 'holds a thread' : 'hold threads'}.` : 'No call is left waiting.'}`,
      },
      {
        watch: () => 'The switch is open. A call now fails at once and never reaches the wire. Watch the threads.',
        done: (w, s) => waiting(w) === 0 && w.t >= s.t + 2000,
        saw: (w, s) => `${n(since(w, s, 'refused'), 'call')} failed at once, so none held a thread. Square requests since the breaker opened: ${since(w, s, 'ownOk')} answered, ${since(w, s, 'ownNoThread')} failed. The caller is healthy, although the dependency is still hung.`,
      },
    ],
  },
  {
    id: 'probe',
    label: 'Test and recover',
    setup: () => openOnHang(SEED),
    beats: [
      {
        watch: () => `The breaker stays open for ${secs(RESET_MS)}, an example value. Then it is half-open. What will it let through?`,
        done: (w) => w.breaker.state === 'half-open' && w.requests.some((r) => r.probe && w.t - r.start >= NET_MS / 2),
        saw: () => 'The wait ended, so the breaker is half-open. The next call goes through as a probe: one call that tests the dependency. Every other call still fails at once.',
      },
      {
        watch: () => 'The dependency is still hung. Follow the probe.',
        done: (w, s) => since(w, s, 'probeFail') > 0,
        saw: (w) => `The probe timed out, so the breaker is ${w.breaker.state} again and the ${secs(RESET_MS)} wait starts over. The test cost one thread for ${secs(TIMEOUT_MS)}, not all ${THREADS}.`,
      },
      {
        watch: () => 'The dependency heals now. The breaker cannot know that yet. When will calls flow again?',
        act: () => [{ type: 'heal' }],
        done: (w, s) => since(w, s, 'probeOk') > 0,
        saw: (w, s) => `Only after the wait. ${n(since(w, s, 'refused'), 'call')} failed at once while the dependency was already well. Then a probe got its answer, the breaker ${w.breaker.state === 'closed' ? 'closed' : 'changed'}, and the count went back to 0. No person did anything.`,
      },
    ],
  },
];

export const freeWorld = () => warm(SEED, true);

/** One or two plain sentences on the free-play system. */
export function describe(w: World): string {
  const b = w.breaker;
  if (!b.on) {
    if (!w.hung) return 'No breaker. All is well while the dependency answers. Hang it and watch the threads.';
    return busy(w) === THREADS
      ? `The pool is full: ${waiting(w)} of ${THREADS} threads wait on a hung dependency, so other requests fail too. Turn the breaker on.`
      : `The dependency is hung and there is no breaker. ${busy(w)} of ${THREADS} threads are taken.`;
  }
  if (b.state === 'open')
    return w.hung
      ? `Open: calls to the hung dependency fail at once, and ${n(busy(w), 'thread is', 'threads are')} taken. A probe goes out after the wait.`
      : 'The dependency is well again, but the breaker is still open. It finds out with a probe when the wait ends.';
  const early = w.requests.filter((r) => r.kind === 'dep' && r.id < b.firstId).length;
  if (b.state === 'closed' && early)
    return `The breaker counts only calls made since it was turned on. ${n(early, 'earlier call still holds a thread', 'earlier calls still hold threads')}, and ${early === 1 ? 'its result does' : 'their results do'} not count.`;
  if (b.state === 'half-open')
    return b.probing
      ? 'Half-open: one probe tests the dependency. Its answer decides whether the breaker closes or opens again.'
      : 'Half-open: the wait is over. The next call to the dependency will be the probe.';
  if (w.hung) return `The dependency is hung. The breaker is still closed, with ${n(b.failures, 'failure')} in a row out of ${THRESHOLD}.`;
  return 'Closed: calls pass through. Hang the dependency, or fail one call and watch the count.';
}
