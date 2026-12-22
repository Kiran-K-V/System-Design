import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { ACK_MS, FALL_MS, inFlight, QUEUE_LIMIT, queued, sample, TO_RECEIVER_MS, TO_ROUTER_MS, type Packet, type Sample, type World } from './tcpSim.ts';

const MID = 92;
const BOX_H = 60;
const ACK_Y = 172;
const HEIGHT = 330;
/** The chart starts zoomed in, then shows more time as the connection gets older. */
const MIN_BINS = 100;
const CHART = { base: 314, height: 84, top: 66 };
const QUEUE_ROWS = 3;
const OTHER_MS = 8;

interface Layout {
  width: number;
  box: number;
  sender: number;
  /** Left edge of the queue, and the size of one place. */
  queue: number;
  place: number;
  router: number;
  routerW: number;
  receiver: number;
  dot: number;
}
const WIDE: Layout = { width: 720, box: 100, sender: 66, queue: 270, place: 16, router: 390, routerW: 96, receiver: 654, dot: 4.5 };
const NARROW: Layout = { width: 380, box: 76, sender: 46, queue: 142, place: 12, router: 224, routerW: 62, receiver: 334, dot: 3.5 };

type Point = readonly [number, number];
const between = (a: Point, b: Point, k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Place 0 is next to leave. */
const placeAt = (g: Layout, i: number): Point => {
  const cols = QUEUE_LIMIT / QUEUE_ROWS;
  return [g.queue + (cols - 0.5 - Math.floor(i / QUEUE_ROWS)) * g.place, MID + ((i % QUEUE_ROWS) - (QUEUE_ROWS - 1) / 2) * g.place];
};

const senderEdge = (g: Layout): Point => [g.sender + g.box / 2, MID];
const gate = (g: Layout): Point => [g.queue, MID];
const routerEdge = (g: Layout): Point => [g.router + g.routerW / 2, MID];
const receiverEdge = (g: Layout): Point => [g.receiver - g.box / 2, MID];

/** Down from the receiver, along the bottom, and up to the sender. */
function ackAt(g: Layout, k: number): Point {
  const down = ACK_Y - (MID + BOX_H / 2);
  const across = g.receiver - g.sender;
  const d = k * (across + 2 * down);
  if (d < down) return [g.receiver, MID + BOX_H / 2 + d];
  if (d < down + across) return [g.receiver - (d - down), ACK_Y];
  return [g.sender, ACK_Y - (d - down - across)];
}

function Mark({ g, p, at: [x, y] }: { g: Layout; p: Packet; at: Point }) {
  if (p.phase === 'ack') return <circle cx={x} cy={y} r={g.dot - 1} fill="var(--bg)" stroke="var(--ok)" strokeWidth={1.8} />;
  if (p.phase === 'dropped') {
    const r = g.dot;
    return <path d={`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`} stroke="var(--bad)" strokeWidth={2.4} strokeLinecap="round" />;
  }
  if (p.resend) return <rect x={x - g.dot} y={y - g.dot} width={g.dot * 2} height={g.dot * 2} rx={1} fill="var(--warn)" />;
  return <circle cx={x} cy={y} r={g.dot} fill="var(--accent)" />;
}

function position(g: Layout, p: Packet, t: number, line: Packet[]): Point {
  const k = Math.min(1, (t - p.from) / (p.at - p.from));
  switch (p.phase) {
    case 'out':
      return between(senderEdge(g), gate(g), (t - p.from) / TO_ROUTER_MS);
    case 'queued':
      return placeAt(g, line.indexOf(p));
    case 'on':
      return between(routerEdge(g), receiverEdge(g), (t - p.from) / TO_RECEIVER_MS);
    case 'ack':
      return ackAt(g, (t - p.from) / ACK_MS);
    case 'dropped': {
      const [x, y] = p.wireLoss ? between(routerEdge(g), receiverEdge(g), 0.5) : gate(g);
      return [x - 6, y + 14 + 34 * k * k];
    }
  }
}

function OtherTraffic({ g, t }: { g: Layout; t: number }) {
  const [x0] = routerEdge(g);
  const [x1] = receiverEdge(g);
  const step = ((x1 - x0) / TO_RECEIVER_MS) * OTHER_MS;
  const shift = ((t % OTHER_MS) / OTHER_MS) * step;
  const marks = Array.from({ length: Math.ceil((x1 - x0) / step) }, (_, i) => x0 + i * step + shift).filter((x) => x < x1);
  return (
    <g>
      <HandText x={(x0 + x1) / 2} y={MID - (g === NARROW ? 42 : 34)} size={14} color="var(--muted)">
        {g === NARROW ? 'others' : 'other traffic'}
      </HandText>
      {marks.map((x, i) => (
        <circle key={i} cx={x} cy={MID - 13} r={g.dot} fill="var(--muted)" />
      ))}
    </g>
  );
}

function WindowChart({ g, w }: { g: Layout; w: World }) {
  const left = 24;
  const right = g.width - 24;
  const { base, height, top } = CHART;
  // The last point is the present, so a cut shows in the frame that explains it.
  const now = sample(w);
  const shown = [...w.trace, now];
  const step = (right - left) / Math.max(MIN_BINS, shown.length);
  const y = (n: number) => base - (n / top) * height;
  const line = (pick: (x: Sample) => number) => shown.map((x, i) => `${i ? `H${(left + i * step).toFixed(1)}V` : `M${left} `}${y(pick(x)).toFixed(1)}`).join('');
  const path = line((x) => x.level);
  return (
    <g>
      <HandText x={left} y={base - height - 14} size={14} anchor="start" color="var(--accent)">
        {w.control ? 'window' : 'sent, no ACK yet'}
      </HandText>
      <HandText x={right} y={base - height - 14} size={14} anchor="end" color="var(--muted)">
        {'- - what the path can hold'}
      </HandText>
      <line x1={left} x2={right} y1={base} y2={base} stroke="var(--border)" />
          <path d={`${path}V${base}H${left}Z`} fill="var(--accent)" opacity={0.12} />
          <path d={line((x) => x.room)} fill="none" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 5" />
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinejoin="round" />
          <circle cx={left + (shown.length - 1) * step} cy={y(now.level)} r={3.5} fill="var(--accent)" />
    </g>
  );
}

/** Draws one moment of the connection. It holds no state of its own. */
export default function TcpPath({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const line = queued(w);
  const full = line.length >= QUEUE_LIMIT;
  const cut = w.control && inFlight(w) > Math.floor(w.window);
  const bottom = MID + BOX_H / 2;
  const queueMid = g.queue + (QUEUE_LIMIT / QUEUE_ROWS / 2) * g.place;
  const wire = { stroke: 'var(--border)', strokeWidth: 1.5, fill: 'none' };
  return (
    <SketchSvg width={g.width} height={HEIGHT} label={`A sender, a router with a queue, and a receiver. ${w.control ? `Window ${Math.floor(w.window)}` : 'No window'}, ${inFlight(w)} segments without an ACK, ${w.drops} dropped. A chart of the window over time.`}>
      <HandText x={16} y={18} size={16} anchor="start" color={cut ? 'var(--warn)' : 'var(--fg)'}>
        {w.control ? `window: ${Math.floor(w.window)}` : 'window: none'}
      </HandText>
      <HandText x={g.width / 2} y={18} size={16} color="var(--muted)">
        {`no ACK yet: ${inFlight(w)}`}
      </HandText>
      <HandText x={g.width - 16} y={18} size={16} anchor="end" color={w.drops ? 'var(--bad)' : 'var(--muted)'}>
        {`dropped: ${w.drops}`}
      </HandText>

      <path d={`M${senderEdge(g)[0]} ${MID}H${g.queue}M${routerEdge(g)[0]} ${MID}H${receiverEdge(g)[0]}`} {...wire} />
      <path d={`M${g.receiver} ${bottom}V${ACK_Y}H${g.sender}V${bottom}`} {...wire} strokeDasharray="4 5" />
      <HandText x={(g.sender + g.receiver) / 2} y={ACK_Y + 16} size={14} color="var(--muted)">
        ACKs
      </HandText>

      <HandText x={queueMid} y={MID - g.place * 1.5 - 9} size={14} color={full ? 'var(--bad)' : 'var(--muted)'}>
        {full ? 'full' : 'queue'}
      </HandText>
      {Array.from({ length: QUEUE_LIMIT }, (_, i) => {
        const [x, y] = placeAt(g, i);
        return <rect key={i} x={x - g.place / 2 + 1} y={y - g.place / 2 + 1} width={g.place - 2} height={g.place - 2} rx={3} fill="var(--bg)" stroke={full ? 'var(--bad)' : 'var(--muted)'} strokeOpacity={full ? 1 : 0.55} />;
      })}

      {[
        ['Sender', g.sender, g.box],
        ['Router', g.router, g.routerW],
        ['Receiver', g.receiver, g.box],
      ].map(([name, x, width]) => (
        <g key={name}>
          <SketchBox cx={+x} cy={MID} w={+width} h={BOX_H} r={8} seed={seedOf(`tcp-${name}`)} />
          <HandText x={+x} y={MID} size={g === NARROW ? 14 : 16}>
            {String(name)}
          </HandText>
        </g>
      ))}

      {w.otherTraffic && <OtherTraffic g={g} t={w.t} />}
      {w.packets.map((p) => (
        <g key={p.id} opacity={p.phase === 'dropped' ? Math.max(0, 1 - ((w.t - p.from) / FALL_MS) ** 3) : 1}>
          <Mark g={g} p={p} at={position(g, p, w.t, line)} />
        </g>
      ))}
      <WindowChart g={g} w={w} />
    </SketchSvg>
  );
}
