/**
 * One phone call between a caller and a voice agent. Time is in milliseconds. The model writes a reply much faster
 * than it is spoken, so written words wait in a queue. A word counts as heard only when it has finished playing,
 * as with a Twilio mark.
 */

/** The model writes one word of audio in this time. Speech takes about five times longer. */
export const WRITE_MS = 70;
/** Time from the start of a turn to the first audio. */
export const THINK_MS = 600;
/** Quiet time after the caller stops before the turn is over. */
export const QUIET_MS = 500;
/** Sound must last this long before the agent reacts to it. */
export const DETECT_MS = 200;
/** The transcript of the first words arrives this long after the caller starts. */
export const WORDS_MS = 700;
/** How long a paused agent waits for words. */
export const WINDOW_MS = 800;
/** Time for the queue to slide up to "now" after a stop. */
export const SETTLE_MS = 400;
const COUGH_MS = 350;
const MMHM_MS = 450;
export const GAP_MS = 150;
const IDLE_MS = 1800;
export const FALL_MS = 1000;
const MARK_MS = 1500;
/** Audio older than this has left the screen. */
const KEEP_MS = 4000;
export const HISTORY = 4;

export const wordMs = (word: string) => 240 + 40 * word.replace(/\W/g, '').length;

export type Phase = 'listening' | 'thinking' | 'speaking' | 'paused';
export type SoundKind = 'speech' | 'cough' | 'mmhm';
export type Action = { type: 'interrupt' } | { type: 'cough' } | { type: 'mmhm' };
type Topic = 'book' | 'day' | 'party' | 'outside' | 'confirm' | 'parking';

interface Line {
  topic: Topic;
  text: string;
}

export const ASK: Line = { topic: 'book', text: 'Book a table for four on Friday.' };
const INTERRUPTIONS: Line[] = [
  { topic: 'day', text: 'No wait, make that Saturday.' },
  { topic: 'party', text: 'Sorry, we are five people.' },
  { topic: 'outside', text: 'Hold on, can we sit outside?' },
];
const FOLLOW_UPS: Line[] = [
  { topic: 'confirm', text: 'Great, please book it.' },
  { topic: 'parking', text: 'Is there any parking?' },
  { topic: 'outside', text: 'Can we sit outside?' },
  { topic: 'book', text: 'One more table on Friday, please.' },
];

/** The model reads only the stored history, so its answer depends on what the history holds. */
export function replyTo(topic: Topic, history: string): string {
  const offered = /seven or eight/.test(history);
  switch (topic) {
    case 'book':
      return 'Sure, Friday for four. I can do seven or eight thirty. Which time?';
    case 'day':
      return offered ? 'Saturday then. Which of those two times?' : 'Sure, Saturday. I can do seven or eight thirty.';
    case 'party':
      return offered ? 'Five it is. Do you want seven or eight thirty?' : 'Five it is. I can do seven or eight thirty.';
    case 'outside':
      return 'Yes, we have seats outside. Shall I hold them?';
    case 'confirm':
      return 'Done, your table is booked. Anything else?';
    case 'parking':
      return 'Yes, there is free parking behind us.';
  }
}

export interface Word {
  id: number;
  word: string;
  ms: number;
  /** When the model wrote it. */
  at: number;
  /** Place in the reply. */
  i: number;
}

/** Agent audio that already left the speaker. A cut piece stopped before the end of its word. */
export interface Piece {
  id: number;
  word: string;
  ms: number;
  from: number;
  to: number;
  cut: boolean;
  talkedOver: boolean;
  reply: number;
  i: number;
}

export interface Fallen {
  id: number;
  word: string;
  ms: number;
  /** Distance ahead of "now" when it was dropped, in ms of audio. */
  ahead: number;
  at: number;
  reply: number;
  i: number;
}

export interface CallerSound {
  id: number;
  kind: SoundKind;
  /** `ms` is the full length. The caller can cut a cough short to speak. */
  words: { word: string; from: number; to: number; ms: number }[];
  from: number;
  to: number;
}

export type Entry =
  | { id: number; who: 'caller'; text: string }
  | { id: number; who: 'agent'; words: string[]; written: number; heard: number; talkedOver: number[]; cancelled: boolean };

export interface Reply {
  id: number;
  words: string[];
  written: number;
  writeAt: number;
}

export interface Mark {
  text: string;
  tone: 'ok' | 'warn' | 'bad' | 'accent' | 'muted';
  until: number;
}

export interface World {
  t: number;
  /** Naive: no barge-in and no truncation. */
  rules: 'bargeIn' | 'naive';
  /** The caller asks something new after a quiet moment, so free play never stops. */
  chatty: boolean;
  phase: Phase;
  nextId: number;
  interrupts: number;
  followUps: number;
  reply: Reply | null;
  queue: Word[];
  /** Start time of the first queued word while it plays. */
  playing: number | null;
  /** Set while paused. `held` is how much of the cut word had played. */
  pause: { at: number; until: number; held: number; settled: boolean } | null;
  /** Words thrown away by the last cancel. Zero once a new reply starts. */
  droppedWords: number;
  past: Piece[];
  fallen: Fallen[];
  caller: CallerSound[];
  /** Events still to come for the sound that is on the line now. */
  live: { id: number; kind: SoundKind; line: Line | null; checkAt: number; wordsAt: number; endAt: number } | null;
  /** The caller has one mouth. A press that cannot start at once waits here. */
  next: { kind: SoundKind; at: number } | null;
  /** The caller's last finished sentence that has no answer yet. */
  ask: Line | null;
  turnAt: number;
  idleAt: number;
  mark: Mark | null;
  history: Entry[];
}

function mark(w: World, text: string, tone: Mark['tone']) {
  w.mark = { text, tone, until: w.t + MARK_MS };
}

const entryOf = (w: World, id: number) => w.history.find((e): e is Entry & { who: 'agent' } => e.id === id && e.who === 'agent');

function remember(w: World, e: Entry) {
  w.history = [...w.history, e].slice(-HISTORY);
}

/** What the model reads: the caller's sentences and the stored part of each reply. */
export function stored(e: Entry, rules: World['rules']): string {
  if (e.who === 'caller') return e.text;
  return e.words.slice(0, rules === 'naive' ? e.written : e.heard).join(' ');
}

function sentence(id: number, kind: SoundKind, line: Line | null, t: number): CallerSound {
  let at = t;
  const words = line
    ? line.text.split(' ').map((word) => ({ word, ms: wordMs(word), from: at, to: (at += wordMs(word)) }))
    : [{ word: kind === 'cough' ? 'cough' : 'mm-hm', ms: kind === 'cough' ? COUGH_MS : MMHM_MS, from: t, to: (at += kind === 'cough' ? COUGH_MS : MMHM_MS) }];
  return { id, kind, words, from: t, to: at };
}

const STARTS: Record<SoundKind, string> = { speech: 'caller starts to talk', cough: 'caller coughs', mmhm: 'caller says mm-hm' };

function startSound(w: World, kind: SoundKind, line: Line | null) {
  const id = w.nextId++;
  const said = kind === 'speech' ? (line ?? INTERRUPTIONS[w.interrupts++ % INTERRUPTIONS.length]) : null;
  const sound = sentence(id, kind, said, w.t);
  w.caller.push(sound);
  w.live = { id, kind, line: said, checkAt: w.t + DETECT_MS, wordsAt: said ? w.t + WORDS_MS : Infinity, endAt: sound.to };
  w.next = null;
  w.idleAt = Infinity;
  mark(w, STARTS[kind], 'muted');
  // New words replace the turn that was about to start.
  if (said) w.turnAt = Infinity;
  if (w.pause && kind !== 'mmhm') w.pause.until = Math.max(w.pause.until, w.t + WINDOW_MS);
}

function startTurn(w: World) {
  const ask = w.ask!;
  const history = w.history.map((e) => stored(e, w.rules)).join(' ');
  const words = replyTo(ask.topic, history).split(' ');
  w.reply = { id: w.nextId++, words, written: 0, writeAt: w.t + THINK_MS };
  w.phase = 'thinking';
  w.droppedWords = 0;
  w.ask = null;
  w.turnAt = w.idleAt = Infinity;
}

function toListening(w: World) {
  w.phase = 'listening';
  w.reply = null;
  w.playing = null;
  w.pause = null;
  w.queue = [];
  if (w.ask && !w.live) w.turnAt = w.t + QUIET_MS;
  else if (!w.live && !w.next) w.idleAt = w.chatty ? w.t + IDLE_MS : Infinity;
}

function write(w: World) {
  const r = w.reply!;
  const i = r.written++;
  r.writeAt = r.written < r.words.length ? w.t + WRITE_MS : Infinity;
  w.queue.push({ id: w.nextId++, word: r.words[i], ms: wordMs(r.words[i]), at: w.t, i });
  if (i === 0) remember(w, { id: r.id, who: 'agent', words: r.words, written: 0, heard: 0, talkedOver: [], cancelled: false });
  const e = entryOf(w, r.id);
  if (e) e.written = r.written;
  if (w.phase === 'thinking') w.phase = 'speaking';
  if (w.phase === 'speaking') w.playing ??= w.t;
}

function finishWord(w: World) {
  const head = w.queue.shift()!;
  const from = w.playing!;
  const talkedOver = w.rules === 'naive' && w.caller.some((s) => s.kind === 'speech' && s.from < w.t && s.to > from);
  w.past.push({ id: head.id, word: head.word, ms: head.ms, from, to: w.t, cut: false, talkedOver, reply: w.reply!.id, i: head.i });
  const e = entryOf(w, w.reply!.id);
  if (e) {
    e.heard = head.i + 1;
    if (talkedOver) e.talkedOver.push(head.i);
  }
  w.playing = w.queue.length ? w.t : null;
  if (!w.queue.length && w.reply!.written === w.reply!.words.length) toListening(w);
}

/** Stop first. The queue is kept until words decide. */
function pausePlayback(w: World) {
  const head = w.queue[0];
  const held = head && w.playing !== null ? w.t - w.playing : 0;
  if (held > 0) w.past.push({ id: w.nextId++, word: head.word, ms: head.ms, from: w.playing!, to: w.t, cut: true, talkedOver: false, reply: w.reply!.id, i: head.i });
  w.playing = null;
  w.phase = 'paused';
  w.pause = { at: w.t, until: w.t + WINDOW_MS, held, settled: false };
  mark(w, 'sound: stop first', 'warn');
}

function resume(w: World) {
  w.pause = null;
  w.phase = w.queue.length ? 'speaking' : 'thinking';
  w.playing = w.queue.length ? w.t : null;
  mark(w, 'no words: resume', 'accent');
}

/** Words confirm a barge-in: cancel the model, flush the queue, keep only what was heard. */
function cancel(w: World) {
  let ahead = 0;
  for (const q of w.queue) {
    w.fallen.push({ id: q.id, word: q.word, ms: q.ms, ahead, at: w.t, reply: w.reply!.id, i: q.i });
    ahead += q.ms;
  }
  const e = entryOf(w, w.reply!.id);
  if (e) e.cancelled = true;
  w.droppedWords = w.queue.length;
  toListening(w);
  mark(w, 'words: cancel reply', 'bad');
}

function onCheck(w: World) {
  const { kind } = w.live!;
  w.live!.checkAt = Infinity;
  const busy = w.phase !== 'listening';
  if (w.rules === 'naive') {
    // The note stays as long as both voices overlap.
    if (busy && kind === 'speech') w.mark = { text: 'talk-over', tone: 'bad', until: w.live!.endAt + MARK_MS };
    return;
  }
  // The classifier labels the sound before the agent reacts to it.
  if (kind === 'mmhm') return mark(w, busy ? 'mm-hm: keep going' : 'mm-hm: no action', 'ok');
  if (w.phase === 'speaking' || w.phase === 'thinking') pausePlayback(w);
}

function onWords(w: World) {
  w.live!.wordsAt = Infinity;
  if (w.rules === 'bargeIn' && w.phase !== 'listening') cancel(w);
}

function onEnd(w: World) {
  const { kind, line } = w.live!;
  w.live = null;
  if (line) {
    remember(w, { id: w.nextId++, who: 'caller', text: line.text });
    w.ask = line;
  } else if (kind === 'cough' && w.phase === 'listening') mark(w, 'no words: ignore', 'muted');
  if (w.next) w.next.at = w.t + GAP_MS;
  else if (w.phase === 'listening') {
    // A cough or "mm-hm" after a sentence must not lose that sentence.
    if (w.ask) w.turnAt = Math.min(w.turnAt, w.t + QUIET_MS);
    else w.idleAt = w.chatty ? w.t + IDLE_MS : Infinity;
  }
}

const wordEnd = (w: World) => (w.playing === null ? Infinity : w.playing + w.queue[0].ms);

/** Order matters for events at the same instant: a word that ends now has been heard. */
const EVENTS: { at: (w: World) => number; fire: (w: World) => void; quiet?: (w: World) => boolean }[] = [
  { at: wordEnd, fire: finishWord },
  { at: (w) => w.live?.checkAt ?? Infinity, fire: onCheck },
  { at: (w) => w.live?.wordsAt ?? Infinity, fire: onWords },
  { at: (w) => (w.pause && !w.pause.settled ? w.pause.at + SETTLE_MS : Infinity), fire: (w) => void (w.pause!.settled = true) },
  { at: (w) => w.live?.endAt ?? Infinity, fire: onEnd },
  { at: (w) => w.pause?.until ?? Infinity, fire: resume },
  { at: (w) => w.reply?.writeAt ?? Infinity, fire: write, quiet: (w) => w.reply!.written > 0 },
  { at: (w) => w.next?.at ?? Infinity, fire: (w) => startSound(w, w.next!.kind, null) },
  { at: (w) => w.turnAt, fire: startTurn },
  {
    at: (w) => w.idleAt,
    fire: (w) => {
      startSound(w, 'speech', FOLLOW_UPS[w.followUps++ % FOLLOW_UPS.length]);
    },
  },
  { at: (w) => (w.fallen.length ? w.fallen[0].at + FALL_MS : Infinity), fire: (w) => void (w.fallen = w.fallen.filter((f) => f.at + FALL_MS > w.t)) },
  { at: (w) => w.mark?.until ?? Infinity, fire: (w) => void (w.mark = null), quiet: () => true },
];

/** The next moment a reader would care about. Single written words and fading notes are skipped. */
export function nextEventAt(w: World): number {
  return Math.min(...EVENTS.map((e) => (e.at(w) !== Infinity && !e.quiet?.(w) ? e.at(w) : Infinity)));
}

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    let at = Infinity;
    let event = EVENTS[0];
    for (const e of EVENTS) {
      const x = e.at(w);
      if (x < at) [at, event] = [x, e];
    }
    if (at > until || at === Infinity) break;
    w.t = at;
    event.fire(w);
    w.past = w.past.filter((p) => p.to > w.t - KEEP_MS);
    w.caller = w.caller.filter((s) => s.to > w.t - KEEP_MS);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  const kind: SoundKind = a.type === 'interrupt' ? 'speech' : a.type;
  if (w.live && (w.live.kind === 'speech' || kind !== 'speech')) {
    w.next = { kind, at: Infinity };
    return w;
  }
  if (w.live) {
    // Words do not wait for a cough or "mm-hm" to end.
    const noise = w.caller.at(-1)!;
    noise.to = noise.words[0].to = w.t;
  }
  startSound(w, kind, null);
  return w;
}

/** A call where the caller has just asked for a table. The agent starts to think at time 0. */
export function call(rules: World['rules'], chatty = false): World {
  const length = sentence(0, 'speech', ASK, 0).to;
  const w: World = {
    t: 0, rules, chatty, phase: 'listening', nextId: 2, interrupts: 0, followUps: 0, reply: null, queue: [], playing: null, pause: null, droppedWords: 0,
    past: [], fallen: [], caller: [sentence(0, 'speech', ASK, -QUIET_MS - length)], live: null, next: null, ask: ASK, turnAt: Infinity, idleAt: Infinity, mark: null,
    history: [{ id: 1, who: 'caller', text: ASK.text }],
  };
  startTurn(w);
  return w;
}
