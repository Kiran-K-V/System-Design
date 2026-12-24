/**
 * The "Easton" voice: Phonon 31M, an open model that runs in a worker on the reader's own device.
 * The first use downloads about 65 MB from Hugging Face. The browser keeps it after that.
 */
import type { PhononTTS, SpeechStream } from 'phonon-tts';
import { Stretch } from './stretch';

const VOICE = 'Easton';
const VOICE_URL = 'https://huggingface.co/gradium/phonon-voices/resolve/48cc4f312168a83651a71485b58640f09ad4bc36/voices/LMDIYE0Oa377Qh6Z.safetensors';
const SAMPLE_RATE = 24000;
/** Silence between two pieces of text, in seconds. */
const GAP = 0.2;
/** Head start before playback, and again when playback catches up with a slow device. */
const LEAD = 0.15;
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
let progress: (megabytes: number) => void = () => {};
let ctx: AudioContext | null = null;
let sources: AudioBufferSourceNode[] = [];
/** Goes up on every halt, so a play loop that is still waiting for audio gives up. */
let run = 0;
const takes = new Map<string, Take>();
const made = { audio: 0, ms: 0 };

/** Call inside a click or key press. Browsers only let sound start from one. */
export const unlockAudio = () => {
  ctx ??= new AudioContext({ sampleRate: SAMPLE_RATE });
  void ctx.resume();
};

export const isLoaded = () => !!tts;

/** `onProgress` gets the megabytes so far. A failed load can be tried again. */
export function loadVoice(onProgress: (megabytes: number) => void): Promise<void> {
  progress = onProgress;
  const files = new Map<string, number>();
  loading ??= (async () => {
    const { PhononTTS } = await import('phonon-tts');
    const model = await PhononTTS.load({
      lang: 'en',
      onProgress: ({ file, loaded }) => {
        files.set(file, loaded);
        progress([...files.values()].reduce((n, bytes) => n + bytes, 0) / 1e6);
      },
    });
    await model.addVoice(VOICE, VOICE_URL);
    tts = model;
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
        if (last) {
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
  for (let i = 0; ; i++) {
    while (i >= take.pcm.length && take.state === 'running') {
      await new Promise<void>((resolve) => (take.wake = resolve));
      if (id !== run) return false;
    }
    if (i >= take.pcm.length) break;
    schedule(stretch.push(take.pcm[i]));
  }
  if (take.state === 'failed') throw new Error('Speech generation failed');
  schedule(stretch.flush());
  schedule(new Float32Array(GAP * SAMPLE_RATE));
  await new Promise<void>((resolve) => (sources.at(-1)!.onended = () => resolve()));
  return id === run;
}
