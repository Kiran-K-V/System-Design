/**
 * Change speech speed without changing its pitch (WSOLA).
 * Takes short overlapping frames from the input at the new speed, and shifts each one a little so it lines up with the frame before.
 * Streaming: push() returns what is ready, flush() returns the end.
 */
const HOP = 300;
const SEARCH = 240;

export class Stretch {
  private buf = new Float32Array(0);
  private pos = 0;
  /** What would naturally follow the last output frame. */
  private next: Float32Array | null = null;

  constructor(private readonly rate: number) {}

  push(pcm: Float32Array): Float32Array {
    if (this.rate === 1) return pcm;
    const buf = new Float32Array(this.buf.length + pcm.length);
    buf.set(this.buf);
    buf.set(pcm, this.buf.length);
    const out: number[] = [];
    while (this.pos + SEARCH + 2 * HOP <= buf.length) {
      const at = this.next ? this.align(buf, this.next) : 0;
      for (let i = 0; i < HOP; i++) {
        const w = this.next ? i / HOP : 1;
        out.push(buf[at + i] * w + (this.next ? this.next[i] * (1 - w) : 0));
      }
      this.next = buf.slice(at + HOP, at + 2 * HOP);
      this.pos += HOP * this.rate;
    }
    const drop = Math.max(0, Math.floor(this.pos) - SEARCH);
    this.buf = buf.slice(drop);
    this.pos -= drop;
    return Float32Array.from(out);
  }

  flush(): Float32Array {
    const end = this.next ?? this.buf;
    this.next = null;
    return this.rate === 1 ? new Float32Array(0) : end;
  }

  /** The start near `pos` whose samples best match `next`. */
  private align(buf: Float32Array, next: Float32Array): number {
    const mid = Math.floor(this.pos);
    let best = mid;
    let top = -Infinity;
    for (let at = Math.max(0, mid - SEARCH); at <= mid + SEARCH; at += 2) {
      let dot = 0;
      let energy = 1e-6;
      for (let i = 0; i < HOP; i += 2) {
        dot += buf[at + i] * next[i];
        energy += buf[at + i] * buf[at + i];
      }
      const score = dot / Math.sqrt(energy);
      if (score > top) {
        top = score;
        best = at;
      }
    }
    return best;
  }
}
