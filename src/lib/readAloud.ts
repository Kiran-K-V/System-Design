/**
 * Read a lesson aloud, on top of focus reading.
 * The natural voice (naturalVoice.ts) speaks by default. The device's own voices are the fallback, and a choice in the voice list.
 * Focus mode owns the current block. This module speaks it, then moves focus to the next one.
 * It waits at quizzes and drills. `l` or the bar button starts and pauses.
 */
import { onPage, once } from './page';
import { activeBlock, enterFocus, followBlock, lessonBlocks, lockFocus } from './focusMode';
import * as natural from './naturalVoice';
import { rankVoices, speechFor, type Speech } from './speechText';
import { rangesFor } from './spokenRanges';

/** loading: getting the natural voice. waiting: stopped at a question, and play goes on to the next block. */
type State = 'idle' | 'loading' | 'playing' | 'paused' | 'waiting';

/** The voice the reader picked: EASTON or a device voice. Empty when they never picked one. */
const VOICE_KEY = 'sd-reader-voice';
const EASTON = 'easton';
/** Set after the first download, so the button stops warning about it. */
const HAVE_KEY = 'sd-easton-downloaded';
const VOICE_MB = 65;
/** Measured on a whole lesson at normal speed. */
const CHARS_PER_SECOND = 15.7;
const RATE_KEY = 'sd-rate';
const RATES = [0.8, 1, 1.2, 1.4, 1.6, 1.8];
/** Above this, a common laptop makes the natural voice slower than it plays. */
const NATURAL_MAX_RATE = 1.4;
/** Texts to generate ahead of the one that plays. */
const AHEAD = 3;
/** A network voice can hang without an error. After this long with no sound, try the next voice. */
const START_TIMEOUT = 6000;
/** Some engines drop a speak() that comes straight after cancel(). */
const CANCEL_GAP = 60;

const synth: SpeechSynthesis | undefined = window.speechSynthesis;

let state: State = 'idle';
let block: HTMLElement | null = null;
let speech: Speech = { chunks: [], waits: false };
/** Where each chunk is on the page. */
let ranges: (Range | null)[] = [];
let chunk = 0;
/** Goes up on every stop or jump, so late events from an old utterance are ignored. */
let run = 0;
/** Held here because Chrome can garbage-collect a live utterance and never fire its end event. */
let current: SpeechSynthesisUtterance | null = null;
let timer = 0;
const broken = new Set<string>();
/** Set when the natural voice cannot load, or this device is too slow for it. */
let naturalOff = false;

const load = (key: string) => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};
const store = (key: string, value: string) => {
  try {
    value ? localStorage.setItem(key, value) : localStorage.removeItem(key);
  } catch {}
};

let rate = RATES.find((r) => String(r) === load(RATE_KEY)) ?? 1;

const voices = () => rankVoices(synth?.getVoices() ?? [], navigator.language, navigator.onLine).filter((v) => !broken.has(v.voiceURI));
const chosenVoice = () => {
  const list = voices();
  const saved = load(VOICE_KEY);
  return list.find((v) => v.voiceURI === saved) ?? list[0];
};

/** The browser asks sites to save data, so a 65 MB voice is not a fair default. */
const savesData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const usesNatural = () => {
  if (naturalOff) return false;
  const list = voices();
  const saved = load(VOICE_KEY);
  return !list.length || saved === EASTON || !(savesData() || list.some((v) => v.voiceURI === saved));
};
const canSpeak = () => !naturalOff || voices().length > 0;
const rates = () => (usesNatural() ? RATES.filter((r) => r <= NATURAL_MAX_RATE) : RATES);
const rateNow = () => Math.min(rate, rates().at(-1)!);

const note = (text: string) => {
  const el = document.getElementById('listen-note');
  if (!el) return;
  el.textContent = text;
  el.hidden = !text;
};

/** Say why nothing plays. In focus reading only the bar is on screen, so the message goes there. */
const explainNoVoice = () => {
  if (document.documentElement.dataset.focus) {
    note('This browser has no English voice.');
    return;
  }
  const help = document.getElementById('listen-help');
  if (!help) return;
  help.querySelector<HTMLElement>('[data-linux]')!.hidden = !/Linux/.test(navigator.userAgent) || /Android/.test(navigator.userAgent) || !/Chrome/.test(navigator.userAgent);
  help.hidden = false;
};

/** Mark the words being spoken, and bring them on screen. Browsers without the Highlight API keep the paragraph highlight only. */
const mark = (range: Range | null) => {
  if (range) {
    const { top, bottom } = range.getBoundingClientRect();
    // The bottom bar covers the last part of the screen.
    if (top < 60 || bottom > innerHeight - 100) scrollBy({ top: top - innerHeight * 0.3, behavior: 'auto' });
  }
  if (!('highlights' in CSS)) return;
  if (range) CSS.highlights.set('speaking', new Highlight(range));
  else CSS.highlights.delete('speaking');
};

const active = () => state === 'playing' || state === 'loading';

/** "Microsoft Aria Online (Natural) - English" is too long for the bar. "Aria" is enough. */
const shortName = (name: string) => name.replace(/^(Microsoft|Google)\s+/, '').replace(/\s*(Online\s*)?\(.*$/, '').replace(/\s+espeak.*$/i, '');

const paintLoad = (done: number) => {
  const bar = document.getElementById('focus-bar');
  if (!bar) return;
  const share = Math.min(1, done / VOICE_MB);
  bar.style.setProperty('--listen-load', String(share));
  bar.querySelector('[data-listen-load]')!.textContent = `Getting voice · ${Math.min(VOICE_MB, Math.round(done))} of ${VOICE_MB} MB`;
};

let lessonChars = 0;
const paintLabel = () => {
  const el = document.querySelector('[data-listen-label]');
  if (!el || !lessonChars) return;
  const time = `about ${Math.max(1, Math.round(lessonChars / CHARS_PER_SECOND / rateNow() / 60))} min`;
  if (!usesNatural()) el.textContent = `Device voice · ${time}`;
  else el.textContent = load(HAVE_KEY) ? `Natural voice · ${time}` : `Natural voice · ${time} · ${VOICE_MB} MB, first time only`;
};

const paint = () => {
  const bar = document.getElementById('focus-bar');
  if (!bar) return;
  bar.dataset.listen = state;
  bar.querySelector('[data-listen-toggle]')!.setAttribute(
    'aria-label',
    state === 'playing' ? 'Pause reading aloud (l)' : state === 'loading' ? 'Getting the voice. Cancel (l)' : 'Read aloud (l)',
  );
  bar.querySelector('[data-listen-status]')!.textContent = state === 'loading' ? 'Getting the voice' : '';
  const rateBtn = bar.querySelector('[data-listen-rate]')!;
  rateBtn.textContent = `${rateNow()}×`;
  rateBtn.setAttribute('aria-label', `Reading speed ${rateNow()} times. Change speed`);
  paintLabel();
};

const paintVoices = () => {
  const list = voices();
  document.querySelectorAll<HTMLElement>('[data-listen-ui]').forEach((el) => (el.hidden = !canSpeak()));
  const help = document.getElementById('listen-help');
  if (help && canSpeak()) help.hidden = true;
  const select = document.querySelector<HTMLSelectElement>('[data-listen-voice]');
  if (!select || !canSpeak()) return;
  select.replaceChildren(...(naturalOff ? [] : [new Option('Easton (natural)', EASTON)]), ...list.map((v) => new Option(`${v.name} · ${v.lang}`, v.voiceURI)));
  const voice = usesNatural() ? undefined : chosenVoice();
  select.value = voice?.voiceURI ?? EASTON;
  document.querySelector('[data-listen-voice-name]')!.textContent = voice ? shortName(voice.name) : 'Easton';
  paintLabel();
};

const setState = (next: State) => {
  state = next;
  // While paused the reader may scroll to a new place to start from. At a question, play always means "next block".
  lockFocus(active() || state === 'waiting');
  paint();
};

const silence = () => {
  run++;
  clearTimeout(timer);
  current = null;
  synth?.cancel();
  natural.halt();
};

const stop = () => {
  note('');
  if (state === 'idle') return;
  silence();
  natural.prepare([]);
  mark(null);
  block = null;
  setState('idle');
};

const open = (next: HTMLElement) => {
  block = next;
  const first = next === lessonBlocks()[0];
  speech = speechFor(next, first);
  ranges = rangesFor(next, first, speech.chunks);
  mark(null);
  chunk = 0;
};

/** Move to the next block that has something to say. Returns false at the end of the lesson. */
const advance = () => {
  const blocks = lessonBlocks();
  for (let i = blocks.indexOf(block!) + 1; i < blocks.length; i++) {
    open(blocks[i]);
    if (!speech.chunks.length) continue;
    followBlock(blocks[i]);
    return true;
  }
  return false;
};

/** The texts that come next, across blocks. Stops at a question, where the reader takes over. */
const upcoming = (): string[] => {
  const blocks = lessonBlocks();
  const texts = speech.chunks.slice(chunk);
  let waits = speech.waits;
  for (let i = blocks.indexOf(block!) + 1; i < blocks.length && texts.length <= AHEAD && !waits; i++) {
    const s = speechFor(blocks[i], false);
    texts.push(...s.chunks);
    waits = s.waits;
  }
  return texts.slice(0, AHEAD + 1);
};

/** Stop using the natural voice on this page visit, and go on with a device voice if there is one. */
const dropNatural = (reason: string) => {
  if (!voices().length) {
    stop();
    note(reason);
    return;
  }
  naturalOff = true;
  note('');
  silence();
  paintVoices();
  setState('playing');
  timer = window.setTimeout(speak, CANCEL_GAP);
};

const speakNatural = async () => {
  const id = ++run;
  try {
    if (!natural.isLoaded()) {
      paintLoad(0);
      setState('loading');
      await natural.loadVoice(paintLoad);
      store(HAVE_KEY, '1');
      if (id !== run) return;
      setState('playing');
    }
    natural.prepare(upcoming());
    mark(ranges[chunk]);
    const finished = await natural.playText(speech.chunks[chunk], rateNow());
    if (!finished || id !== run) return;
  } catch {
    if (id === run) dropNatural('The voice did not load. Check your connection, then press play.');
    return;
  }
  chunk++;
  if (natural.isTooSlow() && voices().length) dropNatural('');
  else speak();
};

const speak = () => {
  if (chunk >= speech.chunks.length) {
    if (speech.waits) {
      note('Your turn. Press play to go on.');
      setState('waiting');
      return;
    }
    if (!advance()) {
      stop();
      return;
    }
  }
  if (usesNatural()) {
    void speakNatural();
    return;
  }
  const voice = chosenVoice();
  if (!synth || !voice) {
    stop();
    paintVoices();
    note('No voice works on this device right now.');
    return;
  }
  mark(ranges[chunk]);
  const id = ++run;
  const u = new SpeechSynthesisUtterance(speech.chunks[chunk]);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = rateNow();
  const fail = () => {
    if (id !== run) return;
    broken.add(voice.voiceURI);
    silence();
    paintVoices();
    timer = window.setTimeout(speak, CANCEL_GAP);
  };
  u.onstart = () => {
    if (id === run) clearTimeout(timer);
  };
  u.onend = () => {
    if (id !== run) return;
    clearTimeout(timer);
    chunk++;
    speak();
  };
  u.onerror = (e) => {
    if (id !== run) return;
    clearTimeout(timer);
    // The browser wants a click first, or something else stopped the speech. The voice itself is fine.
    if (e.error === 'not-allowed' || e.error === 'interrupted' || e.error === 'canceled') setState('paused');
    else fail();
  };
  current = u;
  clearTimeout(timer);
  timer = window.setTimeout(fail, START_TIMEOUT);
  synth.speak(u);
};

/** Cut the current sentence and speak from the current position. */
const restart = () => {
  const wasSpeaking = !!current;
  silence();
  setState('playing');
  if (wasSpeaking) timer = window.setTimeout(speak, CANCEL_GAP);
  // iOS only allows the first speak() inside the click itself, so no timer here.
  else speak();
};

const play = () => {
  const blocks = lessonBlocks();
  if (!blocks.length) return;
  if (!canSpeak()) {
    explainNoVoice();
    return;
  }
  natural.unlockAudio();
  note('');
  if (state === 'waiting') {
    if (!advance()) {
      stop();
      return;
    }
  } else {
    const fromTop = scrollY < 80;
    enterFocus();
    const start = (state === 'idle' && fromTop ? blocks[0] : activeBlock()) ?? blocks[0];
    if (start !== block) open(start);
    // From the top, the title and summary come first, so stay there until the voice reaches the block.
    followBlock(start, start !== blocks[0]);
  }
  restart();
};

const pause = () => {
  silence();
  setState('paused');
};

const toggle = () => (active() ? pause() : play());

const nextRate = () => {
  const list = rates();
  rate = list[(list.indexOf(rateNow()) + 1) % list.length];
  store(RATE_KEY, String(rate));
  if (active()) restart();
  else paint();
};

// Bound once per session: these look the page up fresh, so they survive client-router swaps.
addEventListener('sd-focus-jump', () => {
  const next = activeBlock();
  if (state === 'idle' || !next) return;
  note('');
  open(next);
  if (active()) restart();
  else setState('paused');
});
addEventListener('sd-focus-exit', stop);
addEventListener('pagehide', stop);
document.addEventListener('astro:before-swap', stop);
synth?.addEventListener?.('voiceschanged', paintVoices);
addEventListener('online', paintVoices);
addEventListener('offline', paintVoices);
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'l' || e.ctrlKey || e.metaKey || e.altKey || !document.getElementById('listen-btn')) return;
  const t = e.target as HTMLElement;
  if (t?.matches?.('input, textarea, select, [contenteditable]') || t?.closest?.('dialog[open]')) return;
  e.preventDefault();
  toggle();
});

export function initReadAloud() {
  const btn = document.getElementById('listen-btn');
  const bar = document.getElementById('focus-bar');
  if (!btn || !bar) return;
  if (once(btn)) btn.addEventListener('click', toggle);
  const toggleBtn = bar.querySelector('[data-listen-toggle]');
  if (once(toggleBtn)) {
    toggleBtn.addEventListener('click', toggle);
    bar.querySelector('[data-listen-rate]')!.addEventListener('click', nextRate);
    bar.querySelector('[data-listen-voice]')!.addEventListener('change', (e) => {
      store(VOICE_KEY, (e.target as HTMLSelectElement).value);
      paintVoices();
      if (active()) restart();
      else paint();
    });
  }
  lessonChars = 0;
  paintVoices();
  paint();
  // The length needs every block of the lesson, so it waits until the page is quiet.
  setTimeout(() => {
    lessonChars = lessonBlocks().reduce((n, b, i) => n + speechFor(b, i === 0).chunks.join(' ').length, 0);
    paintLabel();
  }, 300);
}

onPage(initReadAloud);
