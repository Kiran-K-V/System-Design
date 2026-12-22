import type { Scene } from '../sim.ts';
import { FIRST_WINDOW, flood, inFlight, QUEUE_LIMIT, queued, room, RTT_MS, run, tcp, type Action, type World } from './tcpSim.ts';

/** No scene beat may need more simulated time than this. scripts/test-tcp-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 1000;
export const FILE = 60;

const size = (w: World) => Math.floor(w.window);
const dropped = (n: number) => `${n} ${n === 1 ? 'segment was' : 'segments were'} dropped`;
const until = (w: World, stop: (w: World) => boolean) => run(w, 20_000, stop);
/** A connection that has had its first loss and is now close to the limit of the path. */
const settled = () => until(tcp(), (w) => w.cuts === 1 && w.window >= room(w) - 2);

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'flood',
    takeOver: false,
    label: 'Send it all',
    setup: () => flood(FILE),
    beats: [
      {
        watch: () => `First, a sender with no limit. It has ${FILE} segments and sends all of them at once. The router passes them on more slowly, and its queue has ${QUEUE_LIMIT} places.`,
        done: (w) => w.sent >= FILE && !w.packets.some((p) => p.phase === 'out' && !p.resend),
        saw: (w) => `The queue filled, and the router dropped ${w.drops} of ${FILE} segments. The router did not tell the sender.`,
      },
      {
        watch: () => 'The missing ACKs show the sender what was lost. It sends those segments again, just as fast as before.',
        done: (w) => w.acked >= FILE,
        saw: (w) => `The file arrived, but the sender had to send ${w.sent} segments to deliver ${FILE}. On a shared path, that extra traffic also fills the queue for everyone else.`,
      },
    ],
  },
  {
    id: 'start',
    label: 'Slow start',
    setup: tcp,
    beats: [
      {
        watch: () => `Now a new TCP connection. Its window is ${FIRST_WINDOW}: at most ${FIRST_WINDOW} segments may be on the way without an ACK.`,
        done: (w) => w.packets.length === FIRST_WINDOW && w.packets.every((p) => p.phase === 'ack'),
        saw: () => `The sender sent ${FIRST_WINDOW} segments, then stopped. All of them arrived. Until the first ACK is back, the sender must wait, and the link carries nothing.`,
      },
      {
        watch: () => 'Each ACK makes the window one larger. It also frees one place in it. So each ACK lets two new segments go.',
        done: (w) => w.window >= FIRST_WINDOW * 2,
        saw: (w) => `One round trip of ACKs doubled the window from ${FIRST_WINDOW} to ${size(w)}. Nobody told the sender how fast the path is. It learns only from ACKs.`,
      },
      {
        watch: (s) => `The next ${size(s)} segments go out in a burst. Watch the queue in front of the router.`,
        done: (w) => w.drops >= 1 && !w.packets.some((p) => p.phase === 'dropped'),
        saw: (w) => `The window is still below the dashed line, but the burst was too much for the queue: ${dropped(w.drops)}. The sender does not know this yet.`,
      },
      {
        watch: () => 'The news needs time to reach the sender. Until then, its window still grows. Watch the chart.',
        done: (w) => w.cuts === 1,
        saw: (w) => `Three later segments got an ACK, but the lost one did not. So the sender assumes a full path and cuts its window in half, to ${size(w)}. By now, ${dropped(w.drops)}.`,
      },
      {
        watch: () => 'The sender now has too many segments on the way for its smaller window. It stays quiet until enough ACKs arrive. Then it sends the lost segments again.',
        done: (w) => w.acked > 0 && !w.toResend.length && !w.packets.some((p) => p.resend) && !w.unacked.some((u) => u.id < w.cutId),
        saw: (w) => `All lost segments arrived. The window is ${size(w)}, and the queue is short again. The sender slowed down because of one signal: missing ACKs.`,
      },
    ],
  },
  {
    id: 'probe',
    label: 'Careful growth',
    setup: settled,
    beats: [
      {
        watch: (s) => `Some time later. After the cut, the sender does not double any more. It adds about one segment per round trip. The window is now ${size(s)}.`,
        done: (w) => w.window >= room(w),
        saw: (w) => `The window reached ${size(w)}, about what this path can hold: some segments on the wires, and ${QUEUE_LIMIT} in the queue. The sender cannot see that limit, so it goes on.`,
      },
      {
        watch: () => 'The next step up is one too many.',
        done: (w, s) => w.cuts > s.cuts && w.trace.slice(-10).every((x) => x.level <= size(w)),
        saw: (w, s) => `This time, only ${dropped(w.drops - s.drops)}. The window fell to ${size(w)}, and the slow climb starts again. The chart shows the pattern: up slowly, down fast.`,
      },
    ],
  },
  {
    id: 'share',
    label: 'The path changes',
    setup: settled,
    beats: [
      {
        watch: (s) => `The window is ${size(s)}, and it fits the path. Now other traffic arrives and takes half of the link. Nobody tells the sender.`,
        act: () => [{ type: 'traffic', on: true }],
        done: (w, s) => w.cuts > s.cuts,
        saw: (w) => `The router now empties its queue at half the speed, so the queue overflowed. The sender noticed the loss and cut its window to ${size(w)}.`,
      },
      {
        watch: () => 'The other traffic ends, and the link is free again. Nobody tells the sender this either.',
        act: () => [{ type: 'traffic', on: false }],
        done: (w, s) => w.t > s.t + 4 * RTT_MS,
        saw: (w, s) => `The window went from ${size(s)} to ${size(w)}. The sender finds the free space by trying a little more in each round trip. This is why TCP never stops testing the path.`,
      },
    ],
  },
];

/** One plain sentence on how the free-play connection is doing. */
export function describe(w: World): string {
  if (w.loseNext) return 'The next segment that leaves the router will be lost.';
  if (w.lastCut === 'timer' && w.window < w.threshold) return `The timer ran out before an ACK came. The sender started again from a window of 1. It is now ${size(w)}.`;
  if (inFlight(w) > size(w)) return `The sender found a loss and cut its window to ${size(w)}. It waits, because ${inFlight(w)} segments are still on the way.`;
  if (w.toResend.length) return `The window is ${size(w)}. ${w.toResend.length} lost ${w.toResend.length === 1 ? 'segment waits' : 'segments wait'} to be sent again.`;
  if (queued(w).length >= QUEUE_LIMIT) return `The queue is full, and the next segment may be dropped. The sender cannot see this. Its window is ${size(w)}.`;
  if (w.window < w.threshold) return `Slow start: the window is ${size(w)} and doubles each round trip. Lose a segment now, and see how early the growth ends.`;
  return `The window is ${size(w)} and grows by about one segment per round trip. Lose a segment, or ${w.otherTraffic ? 'end the other traffic' : 'let other traffic in'}, and watch the window.`;
}
