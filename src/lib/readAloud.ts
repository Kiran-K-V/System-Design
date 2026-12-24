/**
 * Read a lesson aloud with the browser's own speech engine, on top of focus reading.
 * Focus mode owns the current block. This module speaks it, then moves focus to the next one.
 * It waits at quizzes and drills. `l` or the bar button starts and pauses.
 */
import { onPage, once } from './page';
import { activeBlock, enterFocus, followBlock, lessonBlocks, lockFocus } from './focusMode';
import { rankVoices, speechFor, type Speech } from './speechText';

/** waiting: stopped at a question. Play then goes on to the next block. */
type State = 'idle' | 'playing' | 'paused' | 'waiting';

const VOICE_KEY = 'sd-voice';
const RATE_KEY = 'sd-rate';
const RATES = [0.8, 1, 1.2, 1.4, 1.6, 1.8];
/** A network voice can hang without an error. After this long with no sound, try the next voice. */
const START_TIMEOUT = 6000;
/** Some engines drop a speak() that comes straight after cancel(). */
const CANCEL_GAP = 60;

const synth: SpeechSynthesis | undefined = window.speechSynthesis;

let state: State = 'idle';
let block: HTMLElement | null = null;
let speech: Speech = { chunks: [], waits: false };
let chunk = 0;
/** Goes up on every stop or jump, so late events from an old utterance are ignored. */
let run = 0;
/** Held here because Chrome can garbage-collect a live utterance and never fire its end event. */
let current: SpeechSynthesisUtterance | null = null;
let timer = 0;
const broken = new Set<string>();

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

const paint = () => {
  const bar = document.getElementById('focus-bar');
  if (!bar) return;
  bar.dataset.listen = state;
  bar.querySelector('[data-listen-toggle]')!.setAttribute('aria-label', state === 'playing' ? 'Pause reading aloud (l)' : 'Read aloud (l)');
  const rateBtn = bar.querySelector('[data-listen-rate]')!;
  rateBtn.textContent = `${rate}×`;
  rateBtn.setAttribute('aria-label', `Reading speed ${rate} times. Change speed`);
};

const paintVoices = () => {
  const list = voices();
  document.querySelectorAll<HTMLElement>('[data-listen-ui]').forEach((el) => (el.hidden = !list.length));
  const help = document.getElementById('listen-help');
  if (help && list.length) help.hidden = true;
  const select = document.querySelector<HTMLSelectElement>('[data-listen-voice]');
  if (!select || !list.length) return;
  const saved = load(VOICE_KEY);
  select.replaceChildren(new Option(`Automatic (${list[0].name})`, ''), ...list.map((v) => new Option(`${v.name} · ${v.lang}`, v.voiceURI)));
  select.value = list.some((v) => v.voiceURI === saved) ? saved : '';
};

const setState = (next: State) => {
  state = next;
  // While paused the reader may scroll to a new place to start from. At a question, play always means "next block".
  lockFocus(state === 'playing' || state === 'waiting');
  paint();
};

const silence = () => {
  run++;
  clearTimeout(timer);
  current = null;
  synth?.cancel();
};

const stop = () => {
  note('');
  if (state === 'idle') return;
  silence();
  block = null;
  setState('idle');
};

const open = (next: HTMLElement) => {
  block = next;
  speech = speechFor(next, next === lessonBlocks()[0]);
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

const speak = () => {
  if (!synth) return;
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
  const voice = chosenVoice();
  if (!voice) {
    stop();
    paintVoices();
    note('No voice works on this device right now.');
    return;
  }
  const id = ++run;
  const u = new SpeechSynthesisUtterance(speech.chunks[chunk]);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = rate;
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
  if (!voices().length) {
    explainNoVoice();
    return;
  }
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
    followBlock(start);
  }
  restart();
};

const pause = () => {
  silence();
  setState('paused');
};

const toggle = () => (state === 'playing' ? pause() : play());

const nextRate = () => {
  rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
  store(RATE_KEY, String(rate));
  if (state === 'playing') restart();
  else paint();
};

// Bound once per session: these look the page up fresh, so they survive client-router swaps.
addEventListener('sd-focus-jump', () => {
  const next = activeBlock();
  if (state === 'idle' || !next) return;
  note('');
  open(next);
  if (state === 'playing') restart();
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
      if (state === 'playing') restart();
    });
  }
  paintVoices();
  paint();
}

onPage(initReadAloud);
