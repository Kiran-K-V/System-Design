import type { Beat, Scene } from '../sim.ts';
import { act, BALI, chatOver, emptyWorld, FOLLOW_UPS, HOTEL, OSLO, ROME, run, SYSTEM, TRAIN, usedCells, type Action, type Mark, type Progress, type World } from './prefixSim.ts';

/** No scene beat may need more simulated time than this. scripts/test-prefix-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 8000;

const ask = (question: string[]): Action => ({ type: 'ask', question });
const idle = (w: World) => !w.run && !w.queue.length;

/** Plays requests to the end, one after the other, to build the start of a scene. */
function played(...requests: Action[]): World {
  const w = requests.reduce((s, a) => run(act(s, a), Infinity, idle), emptyWorld());
  // The scene opens at rest: no slide in progress, and no marks of the setup.
  return { ...run(w, w.t + 1000), history: [] };
}

export const count = (p: Progress, mark: Mark) => p.marks.filter((m) => m === mark).length;
const last = (w: World) => w.history[w.history.length - 1];
const reused = (w: World) => count(last(w), 'reused');
const computed = (w: World) => count(last(w), 'computed');
const quote = (words: string[]) => `"${words.join(' ')}"`;
const tokens = (n: number) => `${n} token${n === 1 ? '' : 's'}`;

const beat = (action: Action, watch: (s: World) => string, saw: (s: World) => string): Beat<World, Action> => ({
  watch,
  act: () => [action],
  done: (s, start) => s.finished > start.finished,
  saw,
});

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'none',
    label: 'No cache',
    takeOver: false,
    setup: () => emptyWorld(false),
    beats: [
      beat(
        ask(ROME),
        () => `A request is a row of tokens, small pieces of text. The GPU computes them one after the other here. Then it writes the answer.`,
        (s) => `The GPU computed all ${tokens(computed(s))}. This server has no cache, so it throws the work away.`,
      ),
      beat(
        ask(OSLO),
        () => `A second user asks the same guide about Oslo. Compare the two rows.`,
        (s) => `Only one word differs, but the GPU computed all ${tokens(computed(s))}. It had just done the work for the first ${computed(s) - 1}.`,
      ),
    ],
  },
  {
    id: 'share',
    label: 'Shared start',
    setup: () => emptyWorld(),
    beats: [
      beat(
        ask(ROME),
        () => `Now the server keeps the work, one memory cell per token. The tree is empty, so this request must compute everything.`,
        (s) => `The GPU computed ${tokens(computed(s))}. They stay in memory as one branch, together with the answer.`,
      ),
      beat(
        ask(HOTEL),
        () => `A new question for the same guide. Watch it walk along the branch from the root.`,
        (s) => `The first ${tokens(reused(s))} matched, so the GPU skipped them. The branch split after "${SYSTEM[SYSTEM.length - 1]}", and the ${computed(s)} new tokens grew their own branch.`,
      ),
      beat(
        ask(OSLO),
        () => `This request starts like the Rome request. Where do the two differ?`,
        (s) => `The GPU reused ${reused(s)} of ${tokens(last(s).request.prompt)}. The match ended inside a branch, so the tree split it there. Only "${OSLO[OSLO.length - 1]}" was computed.`,
      ),
    ],
  },
  {
    id: 'chat',
    label: 'Growing chat',
    setup: () => played(ask(HOTEL), ask(ROME)),
    beats: [
      beat(
        { type: 'turn' },
        () => `In a chat, each turn sends everything again: the question, the answer, and the new message ${quote(FOLLOW_UPS[0])}.`,
        (s) => `The GPU reused ${tokens(reused(s))} and computed ${computed(s)}. The old answer was in the tree too, so the walk went past it.`,
      ),
      beat(
        { type: 'turn' },
        () => `The next turn is longer still. It adds ${quote(FOLLOW_UPS[1])}.`,
        (s) => `${reused(s)} reused, ${computed(s)} computed. The chat gets longer, but each turn computes only the new message.`,
      ),
    ],
  },
  {
    id: 'stamp',
    label: 'Changed first',
    takeOver: false,
    setup: () => played(ask(ROME)),
    beats: [
      beat(
        { type: 'stamp', place: 'first' },
        () => `The same Rome request, but the app puts the clock time first. Every other token is the same.`,
        (s) => `${reused(s)} reused, ${computed(s)} computed. A match must start at the root, so one new first token blocks all the rest.`,
      ),
      beat(
        { type: 'stamp', place: 'last' },
        () => `Now the app puts the time last. Watch how far the walk gets.`,
        (s) => `${reused(s)} reused, ${computed(s)} computed. Put text that stays the same first, and text that changes last.`,
      ),
    ],
  },
  {
    id: 'full',
    label: 'Memory full',
    setup: () => played(ask(ROME), ask(HOTEL), ask(TRAIN)),
    beats: [
      beat(
        ask(BALI),
        (s) => `Memory holds ${s.capacity} cells, and ${usedCells(s.tree)} are full. A new question and its answer need ${BALI.length + 1}. Which branch goes?`,
        (s) => `The engine removed ${quote(s.removed)}. It was the leaf, a branch end, that was used longest ago. The shared start stayed.`,
      ),
      beat(
        ask(ROME),
        () => `The Rome question comes back. Its branch is gone.`,
        (s) => `The GPU computed ${tokens(computed(s))} for the second time. To make room, ${quote(s.removed)} went. A cache helps only while the branch is there.`,
      ),
    ],
  },
];

export const freeWorld = () => played({ type: 'ask' }, ask(HOTEL));

export function describe(s: World): string {
  const r = s.run;
  if (r) {
    const { prompt } = r.request;
    switch (r.phase.kind) {
      case 'arrive':
        return `A request with ${tokens(prompt)} arrives. It starts at the root of the tree.`;
      case 'match':
        return `The request walks along the tree. Tokens that match are skipped: ${count(r, 'reused') + 1} of ${prompt} so far.`;
      case 'split':
        return 'The match ends inside a branch, so the branch splits there. Both requests share the first part.';
      case 'evict':
        return 'Memory is full. The leaf that was used longest ago goes, to make room.';
      case 'compute':
        if (r.marks.length >= prompt) return 'The GPU writes the answer. The answer stays in the tree too, so the next chat turn can reuse it.';
        if (r.phase.stored) return 'The whole prompt is in the tree. The GPU still computes the last token, because the answer starts from it.';
        return `No branch goes on with this token, so the GPU computes it. That is slower than reuse. ${count(r, 'reused')} of ${prompt} were reused.`;
    }
  }
  if (s.queue.length) return 'The next request is about to start.';
  const used = usedCells(s.tree);
  const next = used > s.capacity - 5
    ? `Memory is ${used < s.capacity ? 'nearly ' : ''}full. Ask a new question and see which leaf goes.`
    : !s.stamps
      ? 'Put the time first and compare.'
      : chatOver(s)
        ? 'Start a new chat to fill the memory.'
        : 'Send the next chat turn and see how little is computed.';
  const p = last(s);
  return p ? `Last request: ${count(p, 'reused')} reused, ${count(p, 'computed')} computed. ${next}` : `Two chats are in the tree. Send a request. ${next}`;
}
