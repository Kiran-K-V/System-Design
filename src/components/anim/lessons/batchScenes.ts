import type { Beat, Scene } from '../sim.ts';
import { BASE_MS, BUDGET, LONG, READ_MS, SCHED_MS, WRITE_MS, blocked, booked, byId, current, iteration, named, need, run, world, type Action, type Request, type World } from './batchSim.ts';

/** No scene beat may need more simulated time than this. scripts/test-batch-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 400;

/** Four requests: A and C each book 6 slots, B and D book 4. */
const FOUR = [
  { prompt: 2, maxOut: 4, out: 4 },
  { prompt: 2, maxOut: 2, out: 2 },
  { prompt: 3, maxOut: 3, out: 3 },
];
const D = { prompt: 2, maxOut: 2, out: 2 };
const STREAM = { prompt: 2, maxOut: 12, out: 12 };

export const fourRequests = (memory: number, scheduling: 'iteration' | 'request' = 'iteration', dAt = 205) =>
  world({ memory, scheduling, waiting: FOUR, arrivals: [{ ...D, at: dAt }] });
export const longArrives = (prompting: 'whole' | 'chunked') => world({ memory: 60, prompting, waiting: [STREAM, STREAM], arrivals: [{ ...LONG, at: 262 }] });
/** Iteration 2 has ended: A and B stream, and C has not arrived. */
const STREAMING_MS = 216;

/** Iteration `n` is over and the scheduler has finished the turn after it. */
export const settled = (w: World, n: number) => {
  const it = iteration(w, n);
  if (!it) return w.count > n;
  return it.done && w.t >= it.end + SCHED_MS;
};

const ms = (n: number) => `${Math.round(n)} ms`;
const length = (w: World, n: number) => {
  const it = iteration(w, n)!;
  return ms(it.end - it.start);
};
const req = (w: World, name: string): Request => named(w, name)!;
const promptRead = (w: World, name: string) => {
  const c = req(w, name);
  return `${c.read} of ${c.prompt}`;
};

/** The same long prompt read in one piece, for the comparison at the end of the chunk scene. */
const wholeRun = run(longArrives('whole'), 1500);
export const WHOLE = {
  firstToken: req(wholeRun, 'C').firstTokenAt! - req(wholeRun, 'C').arrivedAt,
  gap: req(wholeRun, 'A').maxGap,
};

const beat = (n: number, watch: (s: World) => string, saw: (w: World) => string): Beat<World, Action> => ({
  watch,
  done: (w) => settled(w, n),
  saw,
});

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'whole',
    takeOver: false,
    label: 'Whole batches',
    setup: () => fourRequests(24, 'request'),
    beats: [
      beat(
        2,
        () => 'The simple design first. A, B and C start as one batch. Each column is one iteration: one pass of the GPU, and one new token (here, one word) for each request.',
        () => 'B wrote its last token in iteration 2, but it cannot leave. The server holds every answer until the whole batch ends. D has arrived, and it waits outside.',
      ),
      beat(
        4,
        () => 'The GPU keeps computing for the finished requests. Watch the crossed cells.',
        (w) => `Only now do A, B and C get their answers, all at once. B waited 2 extra iterations. D joins only now, ${ms(req(w, 'D').joinedAt! - req(w, 'D').arrivedAt)} after it arrived, and iteration 5 starts.`,
      ),
    ],
  },
  {
    id: 'join',
    takeOver: false,
    label: 'Join, leave',
    setup: () => fourRequests(24),
    beats: [
      beat(
        2,
        () => 'The same requests. Now a scheduler takes a turn between every two iterations: finished requests leave, waiting ones join.',
        () => 'B left after iteration 2 and got its answer at once. D took the free place at the same turn. No place stayed empty.',
      ),
      beat(
        4,
        () => 'Every request in an iteration gains one token at the same moment, even one that has only just joined.',
        () => 'All four have their answers after 4 iterations. D finished in iteration 4. With whole batches, it finishes in iteration 6.',
      ),
    ],
  },
  {
    id: 'gate',
    takeOver: false,
    label: 'Memory gate',
    setup: () => fourRequests(12, 'iteration', 176),
    beats: [
      beat(
        1,
        (w) => `The GPU now has ${w.memory} memory slots, and one slot holds one token. A request books slots for its largest possible size when it joins.`,
        (w) => {
          const c = blocked(w)!;
          return `A and B booked ${booked(w)} of ${w.memory} slots. ${c.name} needs ${c.need} and ${c.free} are free, so ${c.name} waits. A place is free, but memory is not. Memory is the gate.`;
        },
      ),
      beat(
        2,
        () => 'B needs only two tokens. Watch the memory bar when B leaves.',
        (w) => {
          const d = blocked(w)!;
          return `B left and its 4 slots came back, so C joined between two iterations. ${d.name} has arrived. It needs ${d.need} slots and ${d.free} are free.`;
        },
      ),
      {
        watch: () => 'In the memory bar, the filled part of a booking holds tokens. The empty part is kept for tokens that do not exist yet.',
        done: (w) => settled(w, 4),
        saw: () => 'D joined only when A left and gave its 6 slots back. A booking stays whole until its request ends, even while part of it is empty. That empty room limits how many requests can run.',
      },
    ],
  },
  {
    id: 'long',
    label: 'Long prompt',
    setup: () => longArrives('whole'),
    beats: [
      beat(
        3,
        () => `A and B stream their answers, one word per iteration. Then C arrives with a ${LONG.prompt}-token prompt. The model must read a whole prompt before the first answer token.`,
        (w) => `C joined at once: there was a free place and memory for ${need(req(w, 'C'))} slots. Its whole prompt now goes into one iteration, next to one token each for A and B.`,
      ),
      beat(
        4,
        () => 'This is one iteration too. Watch the text of A and B.',
        (w) => `That iteration took ${length(w, 4)}. The one before took ${length(w, 3)}. A and B got no token for ${ms(req(w, 'A').maxGap)}: their text froze.`,
      ),
    ],
  },
  {
    id: 'chunks',
    label: 'Chunked prefill',
    setup: () => run(longArrives('chunked'), STREAMING_MS),
    beats: [
      beat(
        3,
        () => `The same traffic, just before C arrives, but now with chunked prefill. One iteration takes at most ${BUDGET} tokens: answer tokens first, then as much of a prompt as still fits.`,
        () => `C joins again, but the scheduler cuts its prompt. A and B need one token each, so ${BUDGET - 2} tokens are left for the first chunk.`,
      ),
      beat(
        5,
        () => 'Watch the text of A and B while C reads.',
        (w) => `Iterations 4 and 5 took ${length(w, 4)} each, not ${ms(BASE_MS + READ_MS * LONG.prompt + 2 * WRITE_MS)}. A and B kept writing. C has read ${promptRead(w, 'C')} prompt tokens.`,
      ),
      beat(
        7,
        () => 'Two more chunks. The last one gives C its first token.',
        (w) => {
          const c = req(w, 'C');
          return `The longest wait between two words of A was ${ms(req(w, 'A').maxGap)}, not ${ms(WHOLE.gap)}. The price: C got its first token after ${ms(c.firstTokenAt! - c.arrivedAt)}, not ${ms(WHOLE.firstToken)}.`;
        },
      ),
    ],
  },
];

export const freeWorld = () =>
  run(
    world({
      memory: 60,
      seed: 7,
      waiting: [
        { prompt: 3, maxOut: 10, out: 9 },
        { prompt: 2, maxOut: 7, out: 6 },
      ],
    }),
    200,
  );

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
/** How long free play keeps talking about a long iteration after it ended. */
const RECALL_MS = 200;

/** One or two plain sentences on what the free-play server does now, and what to try. */
export function describe(w: World): string {
  const it = current(w);
  if (!it) return 'The GPU has nothing to do. Send a request.';
  const reading = it.work.find((x) => x.kind === 'read' && x.prompt >= LONG.prompt);
  const others = it.work.filter((x) => x.kind === 'write').map((x) => x.name);
  const chunked = w.prompting === 'chunked';
  if (reading && reading.read > BUDGET) return `The GPU reads all ${reading.prompt} prompt tokens of ${reading.name} in one long iteration. ${others.length ? `${list(others)} must wait for the end of it.` : 'No other answer runs now, so nobody waits.'}`;
  if (reading) return `${reading.name} reads its prompt in chunks: ${reading.before + reading.read} of ${reading.prompt} tokens after this iteration.${others.length ? ` ${list(others)} still ${others.length === 1 ? 'gets' : 'get'} a token each time.` : ''}`;
  const long = w.iterations.find((x) => x.done && w.t - x.end < RECALL_MS && x.work.some((y) => y.read > BUDGET) && x.work.some((y) => y.kind === 'write'));
  if (long) return `Iteration ${long.n} took ${length(w, long.n)}, because it read one long prompt whole. The other answers froze. ${chunked ? 'Now drop in another long prompt and compare.' : 'Choose "In chunks" and drop in another one.'}`;
  const wait = blocked(w);
  if (wait) return `${wait.name} waits at the memory gate: it needs ${wait.need} slots and ${wait.free} ${wait.free === 1 ? 'is' : 'are'} free. It joins when enough slots come back.`;
  if (w.queue.length && w.lanes.includes(null)) return `${byId(w, w.queue[0]).name} has arrived. It does not wait for the others to finish: it joins in the next scheduler turn.`;
  if (w.queue.length) return `All places are taken, so ${list(w.queue.map((id) => byId(w, id).name))} ${w.queue.length === 1 ? 'waits' : 'wait'}. The next one joins in the turn after a request leaves.`;
  const turn = it.start - SCHED_MS;
  const joined = w.lanes.flatMap((id) => (id !== null && byId(w, id).joinedAt === turn ? [byId(w, id).name] : []));
  const left = w.sent.map((id) => byId(w, id)).filter((r) => r.sentAt === turn).map((r) => r.name);
  if (left.length) return `${list(left)} finished and left at once. ${joined.length ? `${list(joined)} joined in the same turn, so the GPU stays busy.` : 'The other requests did not stop.'}`;
  if (joined.length) return `${list(joined)} joined between two iterations. Nobody had to finish first.`;
  const running = list(it.work.map((x) => `${x.name} (word ${byId(w, x.request).made + 1})`));
  const tip = !w.lanes.includes(null) ? 'All places are taken: send one more, and it waits in line.' : chunked ? 'Drop in a long prompt: the other answers keep growing.' : 'Drop in a long prompt and watch the other answers.';
  return `Iteration ${it.n} makes one token for ${running}. ${tip}`;
}
