import type { Beat, Scene } from '../sim.ts';
import { call, DETECT_MS, run, WINDOW_MS, type Action, type Entry, type World } from './bargeSim.ts';

/** No scene beat may need more simulated time than this. scripts/test-barge-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 9000;

type B = Beat<World, Action>;
type Agent = Extract<Entry, { who: 'agent' }>;

export const agents = (w: World) => w.history.filter((e): e is Agent => e.who === 'agent');
const last = (w: World) => agents(w).at(-1)!;
/** The first reply of a scene, the one that gets interrupted. */
const first = (w: World) => agents(w)[0];
const quote = (words: string[]) => `"${words.join(' ')}"`;
/** Two seconds into the first reply. */
const midReply = (rules: World['rules'], heard = 4) => run(call(rules), 9000, (w) => (agents(w)[0]?.heard ?? 0) >= heard);
const done = (w: World) => w.phase === 'listening' && !w.live && w.turnAt === Infinity;

const naive: B[] = [
  {
    watch: () => 'This agent cannot be interrupted. The caller asked for a table. Look right of the "now" line while the agent speaks.',
    done: (w) => (agents(w)[0]?.heard ?? 0) >= 4,
    saw: (w) => `The model wrote all ${last(w).written} words in about a second. The caller has heard ${last(w).heard}. The other words wait in a queue, as audio that is ready to play.`,
  },
  {
    watch: () => 'Now the caller cuts in to change the day. The agent does not listen while it speaks.',
    act: () => [{ type: 'interrupt' }],
    // Ends when the last overlapped word has finished, so that the count is final.
    done: (w) => !w.live && (w.playing === null || w.playing >= w.caller.at(-1)!.to),
    saw: (w) => `Both talked at once. The caller lost ${first(w).talkedOver.length} words of the agent. The history does not know that. It stores all ${first(w).written} words as if the caller heard them.`,
  },
  {
    watch: () => 'The agent finishes its speech. Then the model reads the history and answers the caller.',
    done: (w) => agents(w).length === 2 && done(w),
    saw: (w) => `${quote(last(w).words)} The caller never took in two times. The history is wrong, so the answer is wrong.`,
  },
];

const bargeIn: B[] = [
  {
    watch: () => 'The same call, with barge-in. The caller cuts in while the agent speaks.',
    act: () => [{ type: 'interrupt' }],
    done: (w) => !!w.pause?.settled,
    saw: (w) => `Playback stopped after ${DETECT_MS} ms of sound. The agent does not know yet if these are words. So it keeps the ${w.queue.length} queued words and waits. Stop first, decide second.`,
  },
  {
    watch: () => 'The speech-to-text service turns the sound into words. Look at the queue, right of "now".',
    done: (w) => w.phase === 'listening' && w.fallen.length === 0,
    saw: (w) => `Words arrived, so this is a real barge-in. The agent cancels the reply and drops the queue. The history keeps only what finished playing: ${quote(first(w).words.slice(0, first(w).heard))}`,
  },
  {
    watch: () => 'The caller finishes the sentence. The model answers from the short history.',
    done: (w) => agents(w).length === 2 && done(w),
    saw: (w) => `The history holds no times, so the model does not think that it offered them. It offers them now: ${quote(last(w).words)}`,
  },
];

const cough: B[] = [
  {
    watch: () => 'The agent speaks. The caller coughs.',
    act: () => [{ type: 'cough' }],
    done: (w) => !!w.pause?.settled,
    saw: (w) => `A cough is sound, so the agent stops at once. It cuts the word "${w.queue[0]?.word}" in the middle. Now it waits ${WINDOW_MS} ms for words. Nothing is dropped.`,
  },
  {
    watch: () => 'No words come from the speech-to-text service. Look at the bar that counts down.',
    done: (w, s) => w.phase === 'speaking' && first(w).heard >= first(s).heard + 3,
    saw: (w) => {
      const cut = w.past.filter((p) => p.cut).at(-1);
      return `No words, so it was a false alarm. The agent goes on from where it stopped. The cut word "${cut?.word}" plays again from its start. The history lost nothing.`;
    },
  },
];

const mmhm: B[] = [
  {
    watch: () => 'The agent speaks. The caller says "mm-hm", which means "go on". This is called a backchannel. See if the agent stops.',
    act: () => [{ type: 'mmhm' }],
    done: (w, s) => w.t >= s.t + 900 && !w.live,
    saw: (w) => `A small classifier labelled the sound as a backchannel, so the agent did not pause. ${last(w).heard} words have played and the reply goes on. The classifier can be wrong.`,
  },
  {
    watch: () => 'The reply plays to its end.',
    done: (w) => done(w),
    saw: (w) => `The caller heard all ${last(w).heard} words, and the history stores all of them.`,
  },
];

export const SCENES: Scene<World, Action>[] = [
  { id: 'naive', label: 'No barge-in', takeOver: false, setup: () => call('naive'), beats: naive },
  { id: 'barge', label: 'Barge-in', setup: () => midReply('bargeIn'), beats: bargeIn },
  { id: 'cough', label: 'A cough', setup: () => midReply('bargeIn', 7), beats: cough },
  { id: 'mmhm', label: 'Mm-hm', setup: () => midReply('bargeIn'), beats: mmhm },
];

export const freeWorld = () => call('bargeIn', true);

/** One plain sentence on the free-play call, and what to try. */
export function describe(w: World): string {
  if (w.next) return 'The caller has one voice. The new sound starts when this one ends.';
  const e = agents(w).at(-1);
  switch (w.phase) {
    case 'thinking':
      return 'Thinking: the model and the voice start. Press "Interrupt" now, before any audio plays.';
    case 'paused':
      return `Paused: playback stopped and ${w.queue.length} words wait. Words from the caller cancel them. No words bring them back.`;
    case 'speaking':
      if (w.live?.kind === 'mmhm') return 'The caller says "mm-hm". The agent keeps speaking.';
      return `Speaking: the caller has heard ${e?.heard ?? 0} of ${e?.written ?? 0} written words. Press "Interrupt", "Cough" or "Say mm-hm".`;
    case 'listening':
      if (w.live?.kind === 'speech') return w.mark?.tone === 'bad' ? 'Listening: words arrived, so the reply is cancelled. The caller is still talking.' : 'Listening: the caller talks and the agent is silent. There is nothing to interrupt.';
      return w.ask ? 'Listening: the caller stopped. The agent answers after a short silence.' : 'Listening: the agent waits. Press "Interrupt" to make the caller talk.';
  }
}
