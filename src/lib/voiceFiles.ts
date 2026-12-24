/**
 * The natural voices and their files, pinned to one version. One model of about 65 MB speaks all of them, and a voice adds 0.3 MB.
 * They go into the cache that phonon-tts reads, under the same URLs, so the player finds them there.
 * The model arrives in pieces. A finished piece is kept, so a visit that ends early does not start again from zero.
 */
// Vite gives the same built files that the phonon-tts worker uses.
import wasmUrl from 'phonon-tts/wasm/phonon_tts_bg.wasm?url';
import simdWasmUrl from 'phonon-tts/wasm/phonon_tts_simd_bg.wasm?url';
import threadsWasmUrl from 'phonon-tts/wasm-threads/phonon_tts_bg.wasm?url';
import threadsSimdWasmUrl from 'phonon-tts/wasm-threads/phonon_tts_simd_bg.wasm?url';
// Not part of the package's public files, so it comes by path, without types.
// @ts-expect-error
import { hasRelaxedSimd } from '../../node_modules/phonon-tts/simd.js';

const MODEL = 'https://huggingface.co/gradium/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f';
const WEIGHTS = `${MODEL}/model.q8.gguf`;
const WEIGHTS_BYTES = 64_512_352;

const VOICES = 'https://huggingface.co/gradium/phonon-voices/resolve/48cc4f312168a83651a71485b58640f09ad4bc36/voices';

/** Calm, clear voices for long listening, out of 30 English ones. The first is the default. `id` is what the browser remembers. */
export const NATURAL_VOICES = [
  { id: 'easton', name: 'Easton', about: 'crisp, lively', file: 'LMDIYE0Oa377Qh6Z' },
  { id: 'preston', name: 'Preston', about: 'steady, focused', file: 'qIxlZ7Ei8KvWlyQH' },
  { id: 'everly', name: 'Everly', about: 'soft, relaxed', file: 'vjFyp2BcCyTlUmYb' },
  { id: 'hadley', name: 'Hadley', about: 'even, kind', file: 'bXwrkHhURL1VFJdG' },
  { id: 'spencer', name: 'Spencer', about: 'British, slow', file: 'JOW0vchyswkQUMDS' },
  { id: 'bryony', name: 'Bryony', about: 'British, rich', file: 'gfP44RlHwr2kEwk7' },
];
export const naturalVoice = (id: string | null) => NATURAL_VOICES.find((v) => v.id === id);

export const VOICE_FILES = {
  model: {
    weights: { q8: WEIGHTS },
    tokenizer: `${MODEL}/tokenizer.json`,
    config: `${MODEL}/config.json`,
    voices: Object.fromEntries(NATURAL_VOICES.map((v) => [v.id, `${VOICES}/${v.file}.safetensors`])),
  },
  wasmUrl,
  simdWasmUrl,
  threadsWasmUrl,
  threadsSimdWasmUrl,
};
const SMALL = [VOICE_FILES.model.tokenizer, VOICE_FILES.model.config, ...Object.values(VOICE_FILES.model.voices)];

/** The cache name inside phonon-tts 0.10. */
const CACHE = 'phonon-tts-v1';
const PIECES_CACHE = 'sd-voice-pieces';
const PIECE = 4 * 1024 * 1024;
const LANES = 4;

/** The voice the reader picked: the id of a natural voice, or a device voice. Empty when they never picked one. */
export const VOICE_KEY = 'sd-reader-voice';
/** Set when every file is on this device. */
export const HAVE_KEY = 'sd-easton-downloaded';

let downloading: Promise<void> | null = null;
let onProgress: (megabytes: number) => void = () => {};

const fetchPiece = async (from: number, to: number): Promise<Blob> => {
  const response = await fetch(WEIGHTS, { headers: { Range: `bytes=${from}-${to - 1}` } });
  if (response.status !== 206) throw new Error(`Voice piece: HTTP ${response.status}`);
  // A blob, not a read loop: thousands of small reads block the page while the reader uses it.
  const blob = await response.blob();
  if (blob.size !== to - from) throw new Error('Voice piece: cut short');
  return blob;
};

const downloadWeights = async (cache: Cache) => {
  if (await cache.match(WEIGHTS)) return;
  const kept = await caches.open(PIECES_CACHE);
  const pieces: Blob[] = [];
  let bytes = 0;
  let next = 0;
  const lane = async () => {
    for (let i = next++; i * PIECE < WEIGHTS_BYTES; i = next++) {
      const from = i * PIECE;
      const key = `${WEIGHTS}?piece=${from}`;
      const hit = await kept.match(key);
      pieces[i] = hit ? await hit.blob() : await fetchPiece(from, Math.min(from + PIECE, WEIGHTS_BYTES));
      onProgress((bytes += pieces[i].size) / 1e6);
      if (!hit) await kept.put(key, new Response(pieces[i]));
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  await cache.put(WEIGHTS, new Response(new Blob(pieces), { headers: { 'content-length': String(WEIGHTS_BYTES) } }));
  await caches.delete(PIECES_CACHE);
};

/** Get every file that is not on this device yet. One download runs at a time, and `progress` moves to the latest caller. */
export function downloadVoice(progress: (megabytes: number) => void = () => {}): Promise<void> {
  onProgress = progress;
  downloading ??= (async () => {
    const cache = await caches.open(CACHE);
    await downloadWeights(cache);
    await Promise.all(SMALL.map(async (url) => (await cache.match(url)) ?? cache.add(url)));
    localStorage.setItem(HAVE_KEY, '1');
    dispatchEvent(new Event('sd-voice-ready'));
  })().catch((e) => {
    downloading = null;
    throw e;
  });
  return downloading;
}

type Connection = { saveData?: boolean; effectiveType?: string };
const connection = (navigator as Navigator & { connection?: Connection }).connection;

/** The browser asks sites to save data, so a 65 MB voice is not a fair default. */
export const savesData = () => !!connection?.saveData;

/** The program that runs the voice, about 5 MB. The browser's own cache keeps it, and the player asks for the same URL. */
export async function downloadEngine() {
  // Threads need the headers in vercel.json.
  const threads = crossOriginIsolated && navigator.hardwareConcurrency > 1;
  const response = await fetch(hasRelaxedSimd() ? (threads ? threadsWasmUrl : wasmUrl) : threads ? threadsSimdWasmUrl : simdWasmUrl);
  // Read to the end, or the browser may not keep the file.
  await response.arrayBuffer();
}

/** Get the voice in the background, so the first press of play does not wait for it. */
export async function preloadVoice() {
  try {
    const picked = localStorage.getItem(VOICE_KEY);
    if (savesData() || /2g/.test(connection?.effectiveType ?? '') || (picked && !naturalVoice(picked))) return;
    // Two open tabs would both download it. The second one leaves it to the first.
    await navigator.locks.request('sd-voice', { ifAvailable: true }, async (lock) => {
      if (!lock) return;
      await downloadVoice();
      await downloadEngine();
    });
  } catch {
    // The press of play tries again, and reports it.
  }
}
