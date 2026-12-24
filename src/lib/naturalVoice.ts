/**
 * The "Easton" voice: Phonon 31M, an open model that runs in a worker on the reader's own device.
 * voiceFiles.ts downloads it, in the background when it can.
 */
import type { PhononTTS, SpeechStream } from 'phonon-tts';
import { Stretch } from './stretch';
import { VOICE, VOICE_FILES, downloadVoice } from './voiceFiles';

const SAMPLE_RATE = 24000;
/** Silence between two pieces of text, in seconds. */
const GAP = 0.2;
/** Head start before playback. */
const LEAD = 0.15;
/** Audio to collect before going on, once playback has caught up with generation. In seconds. */
const RESERVE = 3;
/** Judge the device only after this much generated audio, in seconds. */
const JUDGE_AFTER = 8;

/** One piece of text, generated once. Replaying it, or changing speed, reuses the audio. */
interface Take {
  stream: SpeechStream;
  pcm: Float32Array[];
  state: 'running' | 'done' | 'failed';
  /** Called when there is more audio, or when the state changes. */
  wake: () => void;
}

let tts: PhononTTS | null = null;
let loading: Promise<void> | null = null;
let ctx: AudioContext | null = null;
let sources: AudioBufferSourceNode[] = [];
/** Goes up on every halt, so a play loop that is still waiting for audio gives up. */
let run = 0;
const takes = new Map<string, Take>();
const made = { audio: 0, ms: 0 };
/** Playback caught up with generation since the last press of play. Now each text waits for a reserve. */
let behind = false;

/** Call inside a click or key press. Browsers only let sound start from one. */
export const unlockAudio = () => {
  // 'playback' asks for large hardware buffers, which survive a busy or throttled CPU.
  ctx ??= new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: 'playback' });
  void ctx.resume();
  behind = false;
};

// iOS interrupts the audio when the reader leaves the browser.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void ctx?.resume();
});

export const isLoaded = () => !!tts;

/** `onProgress` gets the megabytes so far. A failed load can be tried again. */
export function loadVoice(onProgress: (megabytes: number) => void): Promise<void> {
  const files = downloadVoice(onProgress);
  loading ??= (async () => {
    const { PhononTTS } = await import('phonon-tts');
    // The player downloads what is missing, so it still works where the browser has no cache storage.
    await files.catch(() => {});
    tts = await PhononTTS.load({ lang: 'en', ...VOICE_FILES });
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

const generate = (text: string): Take => {
  const take: Take = { stream: tts!.stream(text, { voice: VOICE }), pcm: [], state: 'running', wake: () => {} };
  // The loop below reports a failure, so this promise has nothing to add.
  take.stream.done.catch(() => {});
  void (async () => {
    try {
      let last = 0;
      for await (const pcm of take.stream) {
        const now = performance.now();
        // The first piece also waits for earlier takes, so it says nothing about speed.
        // A hidden page gets less CPU, so it says nothing about the device.
        if (last && !document.hidden) {
          made.audio += pcm.length / SAMPLE_RATE;
          made.ms += now - last;
        }
        last = now;
        take.pcm.push(pcm);
        take.wake();
      }
      take.state = 'done';
    } catch {
      take.state = 'failed';
    }
    take.wake();
  })();
  return take;
};

/** Generate these texts, in order, and drop everything else. */
export const prepare = (texts: string[]) => {
  for (const [text, take] of takes) {
    if (texts.includes(text)) continue;
    takes.delete(text);
    if (take.state === 'running') take.stream.cancel();
  }
  for (const text of texts) if (!takes.has(text)) takes.set(text, generate(text));
};

/** True when this device makes audio slower than it plays. */
export const isTooSlow = () => made.audio > JUDGE_AFTER && made.audio * 1000 < made.ms;

export const halt = () => {
  run++;
  for (const s of sources) {
    s.onended = null;
    s.stop();
  }
  sources = [];
};

/** Play a prepared text. Resolves true at its end, or false if halt() cut it. Rejects if generation failed. */
export async function playText(text: string, rate: number): Promise<boolean> {
  halt();
  const id = run;
  const audio = ctx!;
  const take = takes.get(text)!;
  const stretch = new Stretch(rate);
  let at = 0;
  /** Wait for a reserve of audio from piece `i` on, or for the end of the text. */
  const refill = async (i: number) => {
    while (take.state === 'running' && take.pcm.slice(i).reduce((n, pcm) => n + pcm.length, 0) < RESERVE * SAMPLE_RATE) {
      await new Promise<void>((resolve) => (take.wake = resolve));
      if (id !== run) return;
    }
  };
  const schedule = (pcm: Float32Array) => {
    if (!pcm.length) return;
    const buffer = audio.createBuffer(1, pcm.length, SAMPLE_RATE);
    buffer.getChannelData(0).set(pcm);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    if (at < audio.currentTime) at = audio.currentTime + LEAD;
    source.start(at);
    at += buffer.duration;
    sources.push(source);
  };
  if (behind) await refill(0);
  if (id !== run) return false;
  for (let i = 0; ; i++) {
    while (i >= take.pcm.length && take.state === 'running') {
      await new Promise<void>((resolve) => (take.wake = resolve));
      if (id !== run) return false;
    }
    if (i >= take.pcm.length) break;
    // Out of audio. One longer pause, not a gap after every short piece.
    if (at && at < audio.currentTime && take.state === 'running') {
      behind = true;
      await refill(i);
      if (id !== run) return false;
    }
    schedule(stretch.push(take.pcm[i]));
  }
  if (take.state === 'failed') throw new Error('Speech generation failed');
  schedule(stretch.flush());
  schedule(new Float32Array(GAP * SAMPLE_RATE));
  await new Promise<void>((resolve) => (sources.at(-1)!.onended = () => resolve()));
  return id === run;
}
