/**
 * Tell the phone that this page plays media.
 * Web Audio alone does not count, so a phone treats the page as idle when the reader opens another app.
 * A silent, looping media element makes it count, and adds play and pause to the lock screen.
 */
const RATE = 8000;
/** Chrome gives media controls only to media longer than 5 seconds. */
const SECONDS = 10;

const silentWav = () => {
  const size = RATE * SECONDS;
  const view = new DataView(new ArrayBuffer(44 + size));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, size, true);
  // In 8-bit WAV, silence is 128.
  new Uint8Array(view.buffer, 44).fill(128);
  return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
};

let media: HTMLAudioElement | null = null;
let controls = { play: () => {}, pause: () => {}, seek: (_seconds: number) => {} };

/** What to do when something outside the page, such as the lock screen, plays, pauses or skips the media. */
export const onMedia = (handlers: typeof controls) => {
  controls = handlers;
};

/** The first call with true must be inside a click or key press. */
export const holdMedia = (on: boolean) => {
  if (!on) {
    media?.pause();
    return;
  }
  if (!media) {
    media = new Audio(silentWav());
    media.loop = true;
    // Another app can take the sound, and then only this event tells. It also follows our own pause, which the caller ignores.
    media.addEventListener('pause', () => media!.paused && controls.pause());
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', () => controls.play());
      navigator.mediaSession.setActionHandler('seekbackward', () => controls.seek(-10));
      navigator.mediaSession.setActionHandler('seekforward', () => controls.seek(10));
    }
  }
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: document.title });
  }
  if (media.paused) media.play().catch(() => {});
};
