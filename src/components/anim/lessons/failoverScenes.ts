import type { Scene } from '../sim.ts';
import { act, BROKEN_MS, mainShare, PAUSE_MS, run, STAGES, start, THRESHOLD, type Action, type Done, type Totals, type World } from './failoverSim.ts';

export const SEED = 5;
/** No scene beat may need more simulated time than this. scripts/test-failover-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 12_000;

const WARM_MS = 5000;
export const warm = (seed: number, opts?: { guard?: boolean; limit?: boolean }) => run(start(seed, opts), WARM_MS);

/** The main provider is broken, the switch has opened, and every call sent before that is finished. */
export const opened = (seed: number) => {
  const w = run(act(warm(seed), { type: 'break', who: 'main' }), Infinity, (x) => x.sw.state === 'open');
  return run(w, Infinity, (x) => x.calls.every((c) => c.to !== 'main'));
};

const since = (w: World, s: World, key: keyof Totals) => w.totals[key] - s.totals[key];
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const fresh = (w: World, s: World) => w.history.filter((d) => d.t > s.t);
const mean = (list: Done[]) => secs(list.reduce((a, d) => a + d.ms, 0) / Math.max(1, list.length));
const direct = (list: Done[], who: 'main' | 'backup') => list.filter((d) => d.answer === who && !d.retried);
const retried = (list: Done[]) => list.filter((d) => d.answer === 'backup' && d.retried);
const stageText = (r: World['ramped'][number]) => `${r.pct}% stage: ${r.toMain} of ${r.sent} calls went to the main provider.`;

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'none',
    label: 'No switch',
    takeOver: false,
    setup: () => warm(SEED, { guard: false }),
    beats: [
      {
        watch: () => 'Each dot is one user call. The router sends it to the main provider, and the answer comes back.',
        done: (w, s) => w.t >= s.t + 3000,
        saw: (w, s) => `All is well. ${n(since(w, s, 'main'), 'answer')} came from the main provider, after ${mean(direct(fresh(w, s), 'main'))} on average. The backup is idle.`,
      },
      {
        watch: () => 'Now the main provider breaks. The router sends each failed call again, to the backup. It has no switch yet.',
        act: () => [{ type: 'break', who: 'main' }],
        done: (w, s) => retried(fresh(w, s)).length >= 6,
        saw: (w, s) => `Users still get answers, but late: ${mean(retried(fresh(w, s)))} on average. Each call first waits on the broken provider. ${n(since(w, s, 'wasted'), 'attempt')} wasted so far, and it does not stop.`,
      },
    ],
  },
  {
    id: 'open',
    label: 'Open switch',
    setup: () => warm(SEED),
    beats: [
      {
        watch: () => `Now there is a switch. It counts failures in a row on the main provider. It opens at ${THRESHOLD}. The main provider breaks.`,
        act: () => [{ type: 'break', who: 'main' }],
        done: (w) => w.sw.state === 'open' && w.t >= w.sw.since + 400,
        saw: () => `${THRESHOLD} failures in a row, so the switch is open. Open means: no more calls to the main provider. Each failed call was sent again to the backup.`,
      },
      {
        watch: () => 'Follow the new calls. Also watch the calls that left for the main provider before the switch opened.',
        done: (w, s) => direct(fresh(w, s), 'backup').length >= 3 && w.calls.every((c) => c.to !== 'main'),
        saw: (w, s) => `New calls go straight to the backup: ${mean(direct(fresh(w, s), 'backup'))}, with no wasted attempt. The older calls failed late, and the backup answered them too.`,
      },
    ],
  },
  {
    id: 'ramp',
    label: 'Probe and ramp',
    setup: () => opened(SEED),
    beats: [
      {
        watch: () => `The switch stays open for a pause of ${PAUSE_MS / 1000} s. The ring shows the time left. Then it is half-open: one call goes through as a test, the probe.`,
        done: (w, s) => since(w, s, 'probeFail') > 0,
        saw: () => 'The main provider is still broken, so the probe failed. The switch is open again and the pause starts again. That user still got an answer, from the backup.',
      },
      {
        watch: () => 'The main provider heals. The switch cannot know that. It waits for the next probe.',
        act: () => [{ type: 'heal', who: 'main' }],
        done: (w) => w.sw.state === 'ramp',
        saw: (w, s) => `The probe got an answer. The router does not send everything back. It starts with ${STAGES[0].pct}% of the calls. The backup answered ${n(since(w, s, 'backup'), 'call')} during this wait.`,
      },
      {
        watch: () => `The rail to the main provider is thin: ${STAGES[0].pct}% of the calls. A stage ends only when its calls succeed.`,
        done: (w) => w.sw.state === 'ramp' && w.sw.stage === 1,
        saw: (w) => `${stageText(w.ramped[0])} No call failed, so the router moves to ${STAGES[1].pct}%.`,
      },
      {
        watch: () => `Now ${STAGES[1].pct}%. If these calls succeed too, the switch closes.`,
        done: (w) => w.sw.state === 'closed' && w.t >= w.sw.since + 1500,
        saw: (w) => `${stageText(w.ramped[1])} The switch is closed again, and the main provider has all the traffic.`,
      },
    ],
  },
  {
    id: 'again',
    label: 'Breaks again',
    setup: () => {
      const w = run(act(opened(SEED), { type: 'heal', who: 'main' }), Infinity, (x) => x.sw.state === 'ramp');
      return run(w, Infinity, (x) => x.sw.state === 'ramp' && x.sw.stage === 1);
    },
    beats: [
      {
        watch: () => `The ramp is at ${STAGES[1].pct}%. Now the main provider breaks again. How many failures will the switch accept now?`,
        act: () => [{ type: 'break', who: 'main' }],
        done: (w) => w.sw.state === 'open' && w.calls.every((c) => c.to !== 'main'),
        saw: (w, s) => `Only one. During a ramp the provider is on trial, so the first failure opens the switch at once. ${n(since(w, s, 'wasted'), 'call')} failed, and ${since(w, s, 'wasted') === 1 ? 'it was' : 'they were'} sent to the backup. The next try starts with a probe.`,
      },
    ],
  },
  {
    id: 'cold',
    label: 'Cold backup',
    setup: () => warm(SEED, { limit: true }),
    beats: [
      {
        watch: () => 'So far the backup took any load. Real providers can refuse a sudden rise with status 429. This backup has had no traffic. The main provider breaks.',
        act: () => [{ type: 'break', who: 'main' }],
        done: (w, s) => since(w, s, 'none') > 0 && w.providers.backup.limitedAt < w.t - 2000 && w.sw.state !== 'closed',
        saw: (w, s) => `The load on the backup went from nothing to everything. It refused ${n(since(w, s, 'limited'), 'call')} with 429. The main provider was off, so ${since(w, s, 'none') === 1 ? 'that user' : 'those users'} got only a "try later" answer.`,
      },
      {
        watch: () => 'The backup now has some traffic. Watch whether it accepts the rest.',
        done: (w, s) => direct(fresh(w, s), 'backup').length >= 6,
        saw: (w, s) => `It does: its limit rose with use, and it refused ${since(w, s, 'limited') || 'no'} more calls. A small steady share on the backup before the outage makes the first jump smaller (idea 4 below).`,
      },
    ],
  },
];

/** Free play has the acceleration limit, as real providers do. */
export const freeWorld = () => warm(SEED, { limit: true });

/** One or two plain sentences on the free-play system. */
export function describe(w: World): string {
  const { main, backup } = w.providers;
  const s = w.sw;
  const limited = (['main', 'backup'] as const).find((who) => !w.providers[who].broken && w.providers[who].limitedAt > w.t - 1500);
  const name = { main: 'main provider', backup: 'backup' };
  if (main.broken && backup.broken) return 'Both providers are broken. Each user still gets a clear "try later" answer, not silence. Heal one of them.';
  if (limited) return `The ${name[limited]} answers 429: its traffic rose too fast. Its limit rises as it gets traffic.`;
  if (backup.broken && s.state !== 'closed') return `The backup is broken, and the switch still sends it ${Math.round(100 * (1 - mainShare(w)))}% of the calls. Those users get a "try later" answer until the main provider has proved itself again.`;
  if (s.state === 'half-open') return 'Half-open: one probe tests the main provider. All other calls go to the backup.';
  if (s.state === 'ramp') return `Ramp: ${STAGES[s.stage].pct}% of calls go to the main provider. One failure opens the switch again.`;
  if (s.state === 'open') return main.broken ? 'Open: all calls go to the backup. A probe tests the main provider after each pause.' : 'The main provider is well again, but the switch is still open. It finds out with the next probe.';
  if (main.broken) return `The main provider is broken. Each call waits ${secs(BROKEN_MS)} on it, then goes to the backup. Failures in a row: ${s.failures} of ${THRESHOLD}.`;
  if (backup.broken) return 'The backup is broken, but no user sees it: the main provider takes the calls. Now break the main provider too.';
  return 'Closed: all calls go to the main provider. Break it and watch the switch.';
}
