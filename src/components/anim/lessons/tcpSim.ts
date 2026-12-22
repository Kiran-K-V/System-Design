/**
 * One TCP sender, one router with a short queue, one receiver. Time is in milliseconds.
 * The sender sees only its own ACKs. It never sees the queue or a drop.
 */

/** Gap between two segments that the sender puts on its own fast link. */
const SEND_MS = 2;
export const TO_ROUTER_MS = 20;
export const TO_RECEIVER_MS = 30;
export const ACK_MS = 50;
export const RTT_MS = TO_ROUTER_MS + TO_RECEIVER_MS + ACK_MS;
/** The router sends one segment in this time when no other traffic uses the link. */
const LINK_MS = 4;
export const QUEUE_LIMIT = 9;
export const FIRST_WINDOW = 10;
const TIMEOUT_MS = 300;
/** ACKs for later segments that tell the sender a segment is lost. */
const LATER_ACKS = 3;
/** How long a dropped segment stays in the drawing. */
export const FALL_MS = 40;
const BIN_MS = 10;
/** Samples kept for the chart. */
export const TRACE_BINS = 240;

export interface Packet {
  /** Send order. A resend gets a new id. */
  id: number;
  segment: number;
  resend: boolean;
  phase: 'out' | 'queued' | 'on' | 'ack' | 'dropped';
  from: number;
  at: number;
  /** The packet will vanish on the second link, or did. */
  wireLoss: boolean;
}

/** What the sender remembers about a segment that has no ACK yet. */
interface Unacked {
  id: number;
  segment: number;
  timeout: number;
  laterAcks: number;
}

export interface Sample {
  /** The window. For the naive sender, the segments without an ACK. */
  level: number;
  /** What the path can hold. */
  room: number;
}

export interface World {
  t: number;
  /** False for the naive sender: its window never moves. */
  control: boolean;
  window: number;
  /** Above this window, growth is one segment per round trip. */
  threshold: number;
  /** Packets with a smaller id were sent before the last cut. Their fate does not move the window again. */
  cutId: number;
  cuts: number;
  lastCut: 'acks' | 'timer' | null;
  /** Segments in the file. Infinity for an endless stream. */
  total: number;
  nextSegment: number;
  nextId: number;
  sendFreeAt: number;
  unacked: Unacked[];
  toResend: number[];
  /** Array order is queue order. */
  packets: Packet[];
  otherTraffic: boolean;
  linkFreeAt: number;
  /** While TCP repairs a loss, each ACK lets this many segments go. It stops a burst of resends. */
  allowance: number;
  loseNext: boolean;
  sent: number;
  acked: number;
  drops: number;
  /** The last samples for the chart, one for each BIN_MS. */
  trace: Sample[];
  bins: number;
}

export type Action = { type: 'lose' } | { type: 'traffic'; on: boolean };

export const queued = (w: World) => w.packets.filter((p) => p.phase === 'queued');
export const inFlight = (w: World) => w.unacked.length;
const linkMs = (w: World) => (w.otherTraffic ? LINK_MS * 2 : LINK_MS);
/** Segments that fit on the wires and in the queue together. */
export const room = (w: World) => RTT_MS / linkMs(w) + QUEUE_LIMIT;

/** Some segments from before the last cut are still not repaired. */
export const repairing = (w: World) => w.toResend.length > 0 || w.unacked.some((u) => u.id < w.cutId);
const maySend = (w: World) => (!w.control || !repairing(w) || w.allowance > 0) && inFlight(w) < Math.floor(w.window) && (w.toResend.length > 0 || w.nextSegment < w.total);

function send(w: World, t: number) {
  const again = w.toResend.shift();
  const segment = again ?? w.nextSegment++;
  const id = w.nextId++;
  w.packets.push({ id, segment, resend: again !== undefined, phase: 'out', from: t, at: t + TO_ROUTER_MS, wireLoss: false });
  w.unacked.push({ id, segment, timeout: t + TIMEOUT_MS, laterAcks: 0 });
  w.sendFreeAt = t + SEND_MS;
  w.sent++;
  if (w.allowance > 0) w.allowance--;
}

function forward(w: World, p: Packet, t: number) {
  const wireLoss = w.loseNext;
  w.loseNext = false;
  Object.assign(p, { phase: 'on', from: t, at: t + (wireLoss ? TO_RECEIVER_MS / 2 : TO_RECEIVER_MS), wireLoss });
  w.linkFreeAt = t + linkMs(w);
}

function drop(w: World, p: Packet, t: number) {
  Object.assign(p, { phase: 'dropped', from: t, at: t + FALL_MS });
  w.drops++;
}

function cut(w: World, why: 'acks' | 'timer') {
  if (!w.control) return;
  w.threshold = Math.max(2, Math.floor(w.window / 2));
  w.window = why === 'acks' ? w.threshold : 1;
  w.allowance = 1;
  w.cutId = w.nextId;
  w.cuts++;
  w.lastCut = why;
}

function markLost(w: World, lost: Unacked[], why: 'acks' | 'timer') {
  if (!lost.length) return;
  w.unacked = w.unacked.filter((u) => !lost.includes(u));
  w.toResend = [...w.toResend, ...lost.map((u) => u.segment)].sort((a, b) => a - b);
  if (lost.some((u) => u.id >= w.cutId)) cut(w, why);
}

function onAck(w: World, id: number) {
  if (!w.unacked.some((u) => u.id === id)) return;
  w.unacked = w.unacked.filter((u) => u.id !== id);
  w.acked++;
  w.allowance = 1;
  if (w.control && id >= w.cutId) w.window += w.window < w.threshold ? 1 : 1 / w.window;
  for (const u of w.unacked) if (u.id < id) u.laterAcks++;
  markLost(w, w.unacked.filter((u) => u.laterAcks >= LATER_ACKS), 'acks');
}

function onPacket(w: World, p: Packet, t: number) {
  switch (p.phase) {
    case 'out':
      // Move it to the end so that array order is queue order.
      w.packets = [...w.packets.filter((x) => x !== p), p];
      if (w.linkFreeAt <= t && !queued(w).length) return forward(w, p, t);
      if (queued(w).length >= QUEUE_LIMIT) return drop(w, p, t);
      Object.assign(p, { phase: 'queued', from: t, at: Infinity });
      return;
    case 'on':
      if (p.wireLoss) return drop(w, p, t);
      Object.assign(p, { phase: 'ack', from: t, at: t + ACK_MS });
      return;
    case 'ack':
      onAck(w, p.id);
  }
  w.packets = w.packets.filter((x) => x !== p);
}

interface Due {
  at: number;
  fire: (w: World, t: number) => void;
}

function nextDue(w: World): Due {
  let due: Due = { at: Infinity, fire: () => {} };
  const consider = (at: number, fire: Due['fire']) => {
    if (at < due.at) due = { at, fire };
  };
  // On a tie the earlier line wins, so a queue place is free before the next segment arrives.
  if (queued(w).length) consider(Math.max(w.t, w.linkFreeAt), (x, t) => forward(x, queued(x)[0], t));
  for (const p of w.packets) consider(p.at, (x, t) => onPacket(x, p, t));
  if (maySend(w)) consider(Math.max(w.t, w.sendFreeAt), send);
  // After a timeout the sender treats everything without an ACK as lost.
  for (const u of w.unacked) consider(u.timeout, (x) => markLost(x, x.unacked, 'timer'));
  return due;
}

export const sample = (w: World): Sample => ({ level: w.control ? Math.floor(w.window) : inFlight(w), room: room(w) });

function moveClock(w: World, t: number) {
  w.t = t;
  for (; w.bins * BIN_MS <= t; w.bins++) w.trace.push(sample(w));
  if (w.trace.length > TRACE_BINS) w.trace = w.trace.slice(-TRACE_BINS);
}

export const nextEventAt = (w: World) => nextDue(w).at;

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const due = nextDue(w);
    if (due.at > until || due.at === Infinity) break;
    moveClock(w, due.at);
    due.fire(w, due.at);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) moveClock(w, until);
  return w;
}

export function act(from: World, a: Action): World {
  const w = structuredClone(from);
  if (a.type === 'lose') w.loseNext = true;
  else w.otherTraffic = a.on;
  return w;
}

function connection(control: boolean, window: number, total: number): World {
  return {
    t: 0,
    control,
    window,
    threshold: Infinity,
    cutId: 0,
    cuts: 0,
    lastCut: null,
    total,
    nextSegment: 0,
    nextId: 0,
    sendFreeAt: 0,
    unacked: [],
    toResend: [],
    packets: [],
    otherTraffic: false,
    linkFreeAt: 0,
    allowance: 0,
    loseNext: false,
    sent: 0,
    acked: 0,
    drops: 0,
    trace: [],
    bins: 0,
  };
}

/** A new TCP connection with an endless stream to send. */
export const tcp = () => connection(true, FIRST_WINDOW, Infinity);
/** A sender without congestion control. It fires the whole file at once. */
export const flood = (segments: number) => connection(false, segments, segments);
