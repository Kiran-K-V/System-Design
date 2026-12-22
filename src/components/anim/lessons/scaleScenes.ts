import type { Scene } from '../sim.ts';
import {
  act,
  allBusy,
  cpuAverage,
  CPU_TARGET,
  createWorld,
  MAX_PODS,
  MIN_PODS,
  QUEUE_TARGET,
  readyPods,
  run,
  startingPods,
  STEP_PODS,
  type Action,
  type Signal,
  type World,
} from './scaleSim.ts';

export const SEED = 7;
/** No scene beat may need more cluster time than this. scripts/test-scale-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 120_000;

/** A calm service. The next check of the autoscaler is 10 seconds away. */
export const calm = (signal: Signal = 'cpu', seed = SEED) => run(createWorld(seed, signal), 60_100);
/** A spike that the autoscaler has already handled. */
export const scaledUp = (seed = SEED) => run(act(calm('cpu', seed), { type: 'spike', on: true }), 345_000);

/** The end of the slow partner story: the CPU signal has added nothing. The next check is 10 seconds away. */
export const stuck = (seed = SEED) => run(act(calm('cpu', seed), { type: 'slow', on: true }), 200_100);

/** The last beat of "Scale down" skips this much calm, so the reader waits only for the end of the 5 minutes. */
const SKIP_MS = 255_000;

const sec = (ms: number) => `${Math.round(ms / 1000)} s`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'spike',
    label: 'A spike',
    setup: () => calm(),
    beats: [
      {
        watch: () => `Jobs arrive much faster now. The autoscaler checks every 15 s and aims for ${CPU_TARGET}% CPU. Watch the queue until the next check.`,
        act: () => [{ type: 'spike', on: true }],
        done: (w) => startingPods(w).length > 0,
        saw: (w) => {
          const c = w.check!;
          return `${c.had} pods at ${c.reading}% CPU are the work of ${c.raw} pods at ${CPU_TARGET}%, so it ordered ${c.now - c.had}. A starting pod takes no work yet. The queue holds ${plural(w.queue.length, 'job')}.`;
        },
      },
      {
        watch: () => 'A new pod must be placed, started and pass its readiness probe. What does the queue do in that time?',
        done: (w, s) => startingPods(s).every((p) => readyPods(w).some((r) => r.no === p.no)),
        saw: (w) =>
          `The queue reached ${w.peak} jobs before the new pods took work. The decision was quick, but capacity came about 45 s later. ${startingPods(w).length ? 'A later check has ordered more.' : 'No check ordered a starting pod twice.'}`,
      },
      {
        watch: () => 'Now more pods take work. The autoscaler checks again while they do. Watch the queue drain, and the two lines in the chart.',
        done: (w) => w.queue.length === 0 && startingPods(w).length === 0,
        saw: (w, s) => {
          const since = w.marks.at(-1)!.t;
          return `The queue is empty ${sec(w.t - since)} after the spike began${w.peak > s.queue.length ? `, after a peak of ${w.peak} jobs` : ''}. ${readyPods(w).length} of at most ${MAX_PODS} pods are ready. Spare pods, or pods added before a known spike, cover this gap.`;
        },
      },
    ],
  },
  {
    id: 'blind',
    label: 'Slow partner',
    setup: () => calm(),
    beats: [
      {
        watch: () => 'Traffic is normal, but a partner service that each job calls gets slow. A hollow ring is a job that waits for the partner. Watch the CPU bars.',
        act: () => [{ type: 'slow', on: true }],
        done: (w) => allBusy(w) && w.queue.length >= 3 && cpuAverage(w) <= 35,
        saw: (w) =>
          `Every slot is taken, yet average CPU is only ${cpuAverage(w)}%: a waiting job holds a slot and uses little CPU. ${plural(w.queue.length, 'job')} wait in the queue.`,
      },
      {
        watch: () => `The autoscaler reads CPU and compares it with ${CPU_TARGET}%. Will it add a pod?`,
        done: (w, s) => w.t >= s.t + 60_000,
        saw: (w, s) =>
          `No. ${w.checks - s.checks} more checks, the last at ${w.check!.reading}%, under the target: still ${readyPods(w).length} pods. The queue went from ${s.queue.length} to ${w.queue.length}, and it grows while the partner stays slow.`,
      },
    ],
  },
  {
    id: 'queue',
    label: 'Queue signal',
    setup: () => stuck(),
    beats: [
      {
        watch: (s) =>
          `The CPU signal left a slow partner, ${readyPods(s).length} pods and ${s.queue.length} waiting jobs. Now the autoscaler reads the queue and aims for ${QUEUE_TARGET} waiting jobs per pod.`,
        act: () => [{ type: 'signal', signal: 'queue' }],
        done: (w) => startingPods(w).length > 0,
        saw: (w) => {
          const c = w.check!;
          const wants = Math.min(c.raw, MAX_PODS);
          const order = wants > c.now ? `One check adds at most ${STEP_PODS} pods here, so it orders ${c.now - c.had} now.` : `It orders ${c.now - c.had}.`;
          return `${c.reading} jobs wait, far more than ${QUEUE_TARGET} for each of ${c.had} pods, so it wants ${wants}. ${order} CPU is still ${cpuAverage(w)}%, and that no longer matters.`;
        },
      },
      {
        watch: () => 'The new pods need time to start, and the queue still grows. Watch what happens when they are ready.',
        done: (w) => startingPods(w).length === 0 && w.queue.length <= 1,
        saw: (w) =>
          `The queue reached ${w.peak} jobs, then the ${readyPods(w).length} pods took it. ${w.queue.length ? `It now holds ${plural(w.queue.length, 'job')}.` : 'It is empty again.'} Load and partner are as before. Only the signal changed.`,
      },
    ],
  },
  {
    id: 'down',
    label: 'Scale down',
    setup: () => scaledUp(),
    beats: [
      {
        watch: (s) => `The spike was handled and ${readyPods(s).length} pods run. Now traffic falls back to normal. Will the autoscaler remove pods?`,
        act: () => [{ type: 'spike', on: false }],
        done: (w, s) => w.t >= s.t + 40_000 && w.check!.outcome === 'hold',
        saw: (w) =>
          `Not yet. CPU is ${w.check!.reading}%, and the formula asks for only ${plural(w.check!.raw, 'pod')}${w.check!.raw < MIN_PODS ? ` (the minimum is ${MIN_PODS})` : ''}. But it keeps ${w.check!.now}: it takes its highest answer of the last 5 minutes.`,
      },
      {
        watch: () => 'The dip was short. The busy traffic comes back.',
        act: () => [{ type: 'spike', on: true }],
        done: (w, s) => w.t >= s.t + 75_000,
        saw: (w) =>
          `The ${readyPods(w).length} pods were still there, so the queue ${w.peak === 0 ? 'stayed empty' : `never passed ${plural(w.peak, 'job')}`}. The price of the wait is some idle pods for a few minutes.`,
      },
      {
        watch: () => 'Traffic falls again and stays low. We skip ahead 4 min 15 s. Watch the countdown on the autoscaler, then the pods.',
        act: () => [
          { type: 'spike', on: false },
          { type: 'skip', ms: SKIP_MS },
        ],
        done: (w, s) => readyPods(w).length <= MIN_PODS + 1 && readyPods(w).length < readyPods(s).length && w.pods.every((p) => p.state === 'ready'),
        saw: (w, s) =>
          `Only now did it remove ${plural(readyPods(s).length - readyPods(w).length, 'pod')}. A removed pod needs about 45 s to start again, so the autoscaler adds fast and removes late.`,
      },
    ],
  },
];

export const freeWorld = () => calm();

/** What is going on in free play, and what to try. */
export function describe(w: World): string {
  const q = w.queue.length;
  const jobsWait = `${plural(q, 'job')} ${q === 1 ? 'waits' : 'wait'}`;
  const starting = startingPods(w).length;
  const pods = readyPods(w).length;
  const emptyQueue = 'An empty queue does not show that the pods are idle, so this signal can remove pods that are still needed.';
  if (starting) return `${plural(starting, 'pod')} ${starting === 1 ? 'is' : 'are'} starting and ${starting === 1 ? 'takes' : 'take'} no work yet. ${jobsWait} in the queue.`;
  if (q > 5 && pods === MAX_PODS) {
    const fix = w.spike && w.slow ? 'Make the partner fast, or end the spike.' : w.slow ? 'Make the partner fast again.' : w.spike ? 'End the spike.' : 'The queue is draining.';
    return `All ${MAX_PODS} pods run, the maximum, and ${jobsWait}. No signal can add more. ${fix}`;
  }
  if (q > 5 && !w.spike && !w.slow) return `The queue is draining. ${jobsWait}.`;
  if (q > 5 && w.signal === 'cpu' && cpuAverage(w) < CPU_TARGET) return `${jobsWait}, but CPU is only ${cpuAverage(w)}%, under the target, so the CPU signal adds nothing. Switch the signal to queue depth.`;
  if (q > 5) return `${jobsWait}. The autoscaler reads its signal at the next check. Watch what it orders.`;
  if (w.check?.outcome === 'hold') {
    const keeps = `the autoscaler holds ${pods} for now`;
    return w.check.signal === 'queue'
      ? `The queue signal asks for fewer pods, but ${keeps}. ${emptyQueue}`
      : `The CPU signal asks for fewer pods, but ${keeps}: it takes the highest answer of the last 5 minutes.`;
  }
  if (allBusy(w)) return `Every slot of the ${pods} pods is taken, and ${q ? jobsWait : 'no job waits yet'}. Watch the next check.`;
  if (w.signal === 'queue') return `${pods} pods keep up, with ${plural(q, 'job')} in the queue. ${emptyQueue}`;
  return `${pods} pods keep up: ${plural(q, 'job')} in the queue, CPU ${cpuAverage(w)}%. Start a spike, or make the partner slow, and pick the signal.`;
}
