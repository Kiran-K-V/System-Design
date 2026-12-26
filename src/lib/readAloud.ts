/**
 * Read a lesson aloud, on top of focus reading.
 * The natural voice (naturalVoice.ts) speaks by default. The device's own voices are the fallback, and a choice in the voice list.
 * Focus mode owns the current block. This module speaks it, then moves focus to the next one.
 * It waits at quizzes and drills. `l` or the bar button starts and pauses. The arrow keys skip 10 seconds.
 */
import { onPage, once } from './page';
import { activeBlock, enterFocus, followBlock, lessonBlocks, lockFocus } from './focusMode';
import * as natural from './naturalVoice';
import { holdMedia, onMedia } from './mediaHold';
import { HAVE_KEY, NATURAL_VOICES, VOICE_KEY, naturalVoice, savesData } from './voiceFiles';
import { rankVoices, speechFor, type Speech } from './speechText';
import { rangesFor } from './spokenRanges';

/** loading: getting the natural voice. waiting: stopped at a question, and play goes on to the next block. */
type State = 'idle' | 'loading' | 'playing' | 'paused' | 'waiting';

const VOICE_MB = 65;
/** Measured on a whole lesson at normal speed. */
const CHARS_PER_SECOND = 15.7;
const RATE_KEY = 'sd-rate';
const RATES = [0.8, 1, 1.2, 1.4, 1.6, 1.8];
/** Above this, a common laptop makes the natural voice slower than it plays. */
const NATURAL_MAX_RATE = 1.4;
/** Texts to generate ahead of the one that plays. A phone slows a page down in the background, so this is a reserve of a minute or more. */
const AHEAD = 8;
/** A network voice can hang without an error. After this long with no sound, try the next voice. */
const START_TIMEOUT = 6000;
/** Some engines drop a speak() that comes straight after cancel(). */
const CANCEL_GAP = 60;
/** Seconds that one press of an arrow key skips. */
const SKIP = 10;
/** Seconds of played audio to keep, so going back does not wait. */
const KEEP = 60;

const synth: SpeechSynthesis | undefined = window.speechSynthesis;

let state: State = 'idle';
let block: HTMLElement | null = null;
let speech: Speech = { chunks: [], waits: false };
/** Where each chunk is on the page. */
let ranges: (Range | null)[] = [];
let chunk = 0;
/** Seconds into the chunk where speech starts or goes on, at normal speed. Device voices always start at 0. */
let from = 0;
/** When the device voice started the current chunk. */
let startedAt = 0;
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

const usesNatural = () => {
  if (naturalOff) return false;
  const list = voices();
  const saved = load(VOICE_KEY);
  return !list.length || !!naturalVoice(saved) || !(savesData() || list.some((v) => v.voiceURI === saved));
};
const chosenNatural = () => naturalVoice(load(VOICE_KEY)) ?? NATURAL_VOICES[0];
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
  const time = `${Math.max(1, Math.round(lessonChars / CHARS_PER_SECOND / rateNow() / 60))} min`;
  if (!usesNatural()) el.textContent = `${time}, device voice`;
  else el.textContent = load(HAVE_KEY) ? `${time}, natural voice` : `${time}, one-time ${VOICE_MB} MB download`;
};

const paint = () => {
  const bar = document.getElementById('focus-bar');
  if (!bar) return;
  bar.dataset.listen = state;
  bar.querySelector('[data-listen-toggle]')!.setAttribute(
    'aria-label',
    state === 'playing' ? 'Pause reading aloud (Space)' : state === 'loading' ? 'Getting the voice. Cancel (Space)' : state === 'idle' ? 'Read aloud (l)' : 'Read aloud (Space)',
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
  // Two spans, so the styled menu can set the name apart. A plain menu shows them as one line.
  const row = (name: string, about: string, value: string) => {
    const option = new Option('', value);
    option.innerHTML = '<span class="voice-name"></span><span class="voice-sep"> · </span><span class="voice-about"></span>';
    option.querySelector('.voice-name')!.textContent = name;
    option.querySelector('.voice-about')!.textContent = about;
    return option;
  };
  const group = (label: string, options: HTMLOptionElement[]) => {
    const el = document.createElement('optgroup');
    el.label = label;
    el.append(...options);
    return options.length ? [el] : [];
  };
  select.replaceChildren(
    ...group('Natural voices', naturalOff ? [] : NATURAL_VOICES.map((v) => row(v.name, v.about, v.id))),
    ...group('Voices on this device', list.map((v) => row(v.name, v.lang, v.voiceURI))),
  );
  const voice = usesNatural() ? undefined : chosenVoice();
  select.value = voice?.voiceURI ?? chosenNatural().id;
  document.querySelector('[data-listen-voice-name]')!.textContent = voice ? shortName(voice.name) : chosenNatural().name;
  paintLabel();
};

const setState = (next: State) => {
  state = next;
  // While paused the reader may scroll to a new place to start from. At a question, play always means "next block".
  lockFocus(active() || state === 'waiting');
  holdMedia(active() && usesNatural());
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
  from = 0;
};

/** Move to the next block that has something to say, or the one before. Returns false at the end, or the start, of the lesson. */
const advance = (step: 1 | -1 = 1) => {
  const blocks = lessonBlocks();
  for (let i = blocks.indexOf(block!) + step; blocks[i]; i += step) {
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

/** Known once the audio is made. Before that, a guess from the text. */
const secondsOf = (text: string) => natural.lengthOf(text) ?? text.length / CHARS_PER_SECOND;

/** The texts just before this one, for going back. */
const recent = (): string[] => {
  const blocks = lessonBlocks();
  const texts = speech.chunks.slice(0, chunk);
  const seconds = () => texts.reduce((n, t) => n + secondsOf(t), 0);
  for (let i = blocks.indexOf(block!) - 1; i >= 0 && seconds() < KEEP; i--) texts.unshift(...speechFor(blocks[i], i === 0).chunks);
  return texts;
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
      if (id !== run) return;
      setState('playing');
    }
    natural.useVoice(chosenNatural().id);
    natural.prepare(upcoming(), recent());
    mark(ranges[chunk]);
    const finished = await natural.playText(speech.chunks[chunk], rateNow(), from);
    if (!finished || id !== run) return;
  } catch {
    if (id === run) dropNatural('The voice did not load. Check your connection, then press play.');
    return;
  }
  chunk++;
  from = 0;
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
    if (id !== run) return;
    clearTimeout(timer);
    startedAt = performance.now();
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
  startedAt = 0;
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

/** Seconds into the current chunk. Device voices do not report it, so that is a guess from the clock. */
const where = () => (current ? (startedAt && (performance.now() - startedAt) / 1000) * rateNow() : (natural.position() ?? from));

const pause = () => {
  from = usesNatural() ? where() : 0;
  silence();
  setState('paused');
};

const toggle = () => (active() ? pause() : play());

const nextRate = () => {
  if (active() && usesNatural()) from = where();
  const list = rates();
  rate = list[(list.indexOf(rateNow()) + 1) % list.length];
  store(RATE_KEY, String(rate));
  if (active()) restart();
  else paint();
};

let skipped = 0;
let skippedAt = 0;
/** Show the skip at the side it goes to. Quick presses add up, so the reader sees the total. */
const showSkip = (seconds: number) => {
  const el = document.getElementById('seek-flash');
  if (!el) return;
  const now = performance.now();
  skipped = now - skippedAt < 800 && Math.sign(skipped) === Math.sign(seconds) ? skipped + seconds : seconds;
  skippedAt = now;
  const label = `${Math.abs(skipped)} seconds`;
  el.dataset.dir = seconds < 0 ? 'back' : 'forward';
  document.querySelector('[data-listen-status]')!.textContent = `${seconds < 0 ? 'Back' : 'Forward'} ${label}`;
  // Restart the animation when it is still running.
  el.classList.remove('is-on');
  void el.offsetWidth;
  el.classList.add('is-on');
};

/** Skip back or forward in time, across paragraphs. A question stops a skip forward, as it stops the voice. */
const seek = (seconds: number) => {
  if (state === 'idle' || state === 'loading') return;
  if (state === 'waiting' && seconds > 0) {
    play();
    return;
  }
  const start = speech.chunks[chunk];
  let t = where() + seconds;
  while (t < 0) {
    if (!chunk && !advance(-1)) {
      t = 0;
      break;
    }
    chunk = (chunk || speech.chunks.length) - 1;
    t += secondsOf(speech.chunks[chunk]);
  }
  while (chunk < speech.chunks.length && t >= secondsOf(speech.chunks[chunk])) {
    t -= secondsOf(speech.chunks[chunk]);
    chunk++;
    if (chunk < speech.chunks.length) continue;
    if (speech.waits || !advance()) t = 0;
  }
  from = t;
  if (!usesNatural()) {
    from = 0;
    if (seconds > 0 && speech.chunks[chunk] === start) chunk++;
  }
  if (state === 'paused') mark(ranges[chunk] ?? null);
  else restart();
  showSkip(seconds);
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
// The lock screen, a headset button, or another app that takes the sound.
onMedia({
  play: () => active() || play(),
  pause: () => active() && pause(),
  seek,
});
addEventListener('sd-voice-ready', paintLabel);
document.addEventListener('astro:before-swap', stop);
synth?.addEventListener?.('voiceschanged', paintVoices);
addEventListener('online', paintVoices);
addEventListener('offline', paintVoices);
const SKIP_KEYS: Record<string, number> = { ArrowLeft: -SKIP, ArrowUp: -SKIP, ArrowRight: SKIP, ArrowDown: SKIP };
/** Things that use Space themselves. */
const SPACE_OWNERS = 'video, button, a[href], input, textarea, select, summary, [contenteditable], [role="button"], [tabindex]:not([tabindex="-1"]), dialog[open], astro-island';
// A mouse click leaves focus on a toolbar control. Space must still mean play or pause there, as in a video player.
let pointed = false;
addEventListener('pointerdown', () => (pointed = true), true);
addEventListener('keydown', (e) => e.key === 'Tab' && (pointed = false), true);
addEventListener('keydown', (e) => {
  const skip = SKIP_KEYS[e.key];
  const space = e.key === ' ';
  if ((e.key.toLowerCase() !== 'l' && !skip && !space) || e.ctrlKey || e.metaKey || e.altKey || !document.getElementById('listen-btn')) return;
  const t = e.target as HTMLElement;
  if (space) {
    // With no voice on, Space scrolls the page.
    if (state === 'idle' || e.shiftKey) return;
    if (t?.closest?.(SPACE_OWNERS)) {
      if (!pointed || !t.matches('#focus-bar button, #focus-bar select, #listen-btn')) return;
      t.blur();
    }
    e.preventDefault();
    if (!e.repeat) toggle();
    return;
  }
  // closest, not matches: in the styled voice menu the focused element is an option inside the select.
  if (t?.closest?.('input, textarea, select, [contenteditable], dialog[open]')) return;
  if (skip) {
    // Diagrams have their own arrow keys. With no voice on, the arrows scroll the page.
    if (e.shiftKey || state === 'idle' || state === 'loading' || t?.closest?.('astro-island')) return;
    e.preventDefault();
    seek(skip);
    return;
  }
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
      // Another voice has other timing, so it takes the sentence from the start.
      from = 0;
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
