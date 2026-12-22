import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { clockText, secs } from './clocksScenes.ts';
import { errorAt, jump, lastWrite, misordered, NAMES, reading, truthPair, wrong, type Dated, type Server, type World, type Write } from './clocksSim.ts';

interface Layout {
  width: number;
  height: number;
  servers: [number, number];
  box: number;
  /** Where the store compares a write from each server. */
  slot: [number, number];
  slotY: number;
  storeY: number;
  /** Top of the true-time panel. */
  axis: number;
  plot: [number, number];
}
const WIDE: Layout = { width: 720, height: 462, servers: [112, 608], box: 192, slot: [138, 582], slotY: 204, storeY: 204, axis: 292, plot: [196, 640] };
const NARROW: Layout = { width: 380, height: 626, servers: [95, 285], box: 182, slot: [95, 285], slotY: 204, storeY: 316, axis: 392, plot: [68, 312] };

const SERVER_Y = 92;
const CARD_W = 136;
const CARD_H = 44;
const FALL = 14;

const ease = (p: number) => {
  const k = Math.max(0, Math.min(1, p));
  return k * k * (3 - 2 * k);
};
const between = (a: number, b: number, p: number) => a + (b - a) * p;
/** Minutes and seconds, short enough for the comparison under a card. */
const short = (ms: number) => clockText(ms).slice(3);

/** Server A is always a circle and server B a square, wherever its writes appear. */
function Mark({ server, x, y, color, hollow = false }: { server: Server; x: number; y: number; color: string; hollow?: boolean }) {
  const fill = hollow ? 'var(--bg)' : color;
  return server === 0 ? (
    <circle cx={x} cy={y} r={7} fill={fill} stroke={color} strokeWidth={2} />
  ) : (
    <rect x={x - 6.5} y={y - 6.5} width={13} height={13} rx={2} fill={fill} stroke={color} strokeWidth={2} />
  );
}

function ServerBox({ g, w, server }: { g: Layout; w: World; server: Server }) {
  const x = g.servers[server];
  const c = w.clocks[server];
  const error = errorAt(c, w.t);
  const stepped = jump(w, server);
  const off = Math.abs(error) >= 50;
  const status = stepped
    ? `jumped ${stepped < 0 ? 'back' : 'ahead'} ${secs(stepped)}`
    : off
      ? `${secs(error)} ${error > 0 ? 'ahead' : 'behind'}`
      : 'on time';
  const tone = stepped < 0 ? 'var(--bad)' : off || stepped ? 'var(--warn)' : 'var(--ok)';
  // The hand goes round once in 10 seconds of this server's own clock.
  const angle = ((reading(w, server) / 10_000) * 2 * Math.PI) % (2 * Math.PI);
  const dial = x - g.box / 2 + 26;
  const x1 = x - g.box / 2 + 48;
  const last = lastWrite(w, server);
  const told = last && (last.phase === 'done' || (last.phase === 'reply' && w.t - last.from >= last.at - last.from - 1));
  return (
    <g>
      <SketchBox cx={x} cy={SERVER_Y} w={g.box} h={92} r={8} seed={seedOf(`clocks-server-${server}`)} stroke={stepped < 0 ? 'var(--bad)' : 'var(--fg)'} />
      <Mark server={server} x={x - 42} y={SERVER_Y - 28} color="var(--fg)" />
      <HandText x={x + 6} y={SERVER_Y - 28} size={16}>
        {`Server ${NAMES[server]}`}
      </HandText>
      <circle cx={dial} cy={SERVER_Y + 2} r={13} fill="none" stroke="var(--muted)" strokeWidth={1.4} />
      <line x1={dial} y1={SERVER_Y + 2} x2={(dial + 10 * Math.sin(angle)).toFixed(1)} y2={(SERVER_Y + 2 - 10 * Math.cos(angle)).toFixed(1)} stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" />
      <HandText x={x1} y={SERVER_Y + 2} size={g === NARROW ? 18 : 22} mono anchor="start">
        {clockText(reading(w, server))}
      </HandText>
      <HandText x={x} y={SERVER_Y + 30} size={14} mono color={tone}>
        {status}
      </HandText>
      {told && (
        <HandText x={x} y={SERVER_Y + 64} size={14} color="var(--ok)">
          customer told: saved
        </HandText>
      )}
    </g>
  );
}

function Card({ x, y, value, stamp, color, dropped = false }: { x: number; y: number; value: number; stamp: number; color: string; dropped?: boolean }) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <rect x={-CARD_W / 2} y={-CARD_H / 2} width={CARD_W} height={CARD_H} rx={8} fill="var(--bg)" stroke={color} strokeWidth={2} strokeDasharray={dropped ? '5 4' : undefined} />
      <HandText x={0} y={-9} size={16} mono color={dropped ? 'var(--bad)' : 'var(--fg)'}>
        {`x = ${value}`}
      </HandText>
      <HandText x={0} y={11} size={14} mono color="var(--muted)">
        {clockText(stamp)}
      </HandText>
      {dropped &&
        [-1, 1].map((side) => (
          <path key={side} d={`M${side * 52 - 7} -16 l14 14 m0 -14 l-14 14`} stroke="var(--bad)" strokeWidth={2.5} strokeLinecap="round" />
        ))}
    </g>
  );
}

/** A write on its way, at the store, or dropped, and the answer going back. */
function Flight({ g, w, x }: { g: Layout; w: World; x: Write }) {
  const from = g.servers[x.server];
  const slot = g.slot[x.server];
  const p = (w.t - x.from) / (x.at - x.from);
  const startY = SERVER_Y + 70;
  if (x.phase === 'queued') return null;
  if (x.phase === 'going') return <Card x={between(from, slot, ease(p))} y={between(startY, g.slotY, ease(p))} value={x.value} stamp={x.stamp} color="var(--accent)" />;
  const verdictY = g.slotY + CARD_H / 2 + FALL + 14;
  if (x.phase === 'compare') {
    const text = !w.store ? 'database is empty' : `${short(x.stamp)} > ${short(w.store.stamp)}?`;
    return (
      <g>
        <Card x={slot} y={g.slotY} value={x.value} stamp={x.stamp} color="var(--accent)" />
        <HandText x={slot} y={verdictY} size={14} mono color="var(--accent)">
          {text}
        </HandText>
      </g>
    );
  }
  const since = w.t - (x.phase === 'reply' ? x.from : x.from - 1000);
  const reply = x.phase === 'reply' && (
    <g transform={`translate(${between(x.kept ? g.width / 2 : slot, from, ease(p)).toFixed(1)} ${between(x.kept ? g.storeY - 62 : g.slotY - 40, startY - 6, ease(p)).toFixed(1)})`}>
      <rect x={-30} y={-12} width={60} height={24} rx={12} fill="var(--bg)" stroke="var(--ok)" strokeWidth={1.5} />
      <HandText x={0} y={0} size={14} color="var(--ok)">
        saved
      </HandText>
    </g>
  );
  if (x.kept) {
    const k = ease(since / 350);
    return (
      <g>
        {k < 1 && <Card x={between(slot, g.width / 2, k)} y={between(g.slotY, g.storeY, k)} value={x.value} stamp={x.stamp} color="var(--ok)" />}
        {reply}
      </g>
    );
  }
  return (
    <g>
      <Card x={slot} y={g.slotY + FALL * ease(since / 500)} value={x.value} stamp={x.stamp} color="var(--bad)" dropped />
      <HandText x={slot} y={verdictY + 4} size={14} color="var(--bad)">
        dropped, no error
      </HandText>
      {reply}
    </g>
  );
}

function Store({ g, w }: { g: Layout; w: World }) {
  const x = g.width / 2;
  const bad = wrong(w);
  const color = bad ? 'var(--bad)' : w.store ? 'var(--ok)' : 'var(--muted)';
  return (
    <g>
      <SketchBox cx={x} cy={g.storeY} w={200} h={90} r={8} seed={seedOf('clocks-store')} stroke={color} />
      <HandText x={x} y={g.storeY - 27} size={16}>
        Database
      </HandText>
      {w.store ? (
        <g>
          <Mark server={w.store.server} x={x - 42} y={g.storeY} color={color} />
          <HandText x={x + 8} y={g.storeY} size={18} mono color={color}>
            {`x = ${w.store.value}`}
          </HandText>
          <HandText x={x} y={g.storeY + 26} size={14} mono color="var(--muted)">
            {clockText(w.store.stamp)}
          </HandText>
        </g>
      ) : (
        <HandText x={x} y={g.storeY + 12} size={14} color="var(--muted)">
          empty
        </HandText>
      )}
      <HandText x={x} y={g.storeY + 62} size={14} color={bad ? 'var(--bad)' : 'var(--muted)'}>
        {bad ? `x = ${w.newest!.value} was newer: lost` : 'larger stamp wins'}
      </HandText>
    </g>
  );
}

function TimeSync({ g, w }: { g: Layout; w: World }) {
  const x = g.width / 2;
  const sync = w.sync;
  const y = 22;
  const p = sync ? ease((w.t - sync.from) / (sync.at - sync.from)) : 0;
  return (
    <g>
      <SketchBox cx={x} cy={y} w={116} h={34} r={8} seed={seedOf('clocks-ntp')} stroke={sync ? 'var(--accent)' : 'var(--muted)'} dashed={!sync} />
      <HandText x={x} y={y} size={14} color={sync ? 'var(--accent)' : 'var(--muted)'}>
        Time server
      </HandText>
      {sync &&
        g.servers.map((sx) => {
          const edge = sx < x ? x - 62 : x + 62;
          return <circle key={sx} cx={between(edge, sx, p).toFixed(1)} cy={between(y, SERVER_Y - 46, p).toFixed(1)} r={6} fill="var(--accent)" />;
        })}
    </g>
  );
}

/** The stored write and the newest other one on the true time line: when each happened, and when its stamp says it happened. */
function Truth({ g, w }: { g: Layout; w: World }) {
  const narrow = g === NARROW;
  const writes = truthPair(w);
  const times = writes.flatMap((x) => [x.sentAt, x.stamp]);
  const lo = Math.min(...times);
  const hi = Math.max(...times);
  const span = Math.max(600, hi - lo);
  const px = (ms: number) => between(g.plot[0], g.plot[1], (ms - (lo + hi) / 2) / span + 0.5);
  const top = g.axis;
  const rows = narrow ? [top + 78, top + 156] : [top + 58, top + 116];
  const color = (x: Dated) => (x.kept === null ? 'var(--accent)' : x.kept ? (w.store?.value === x.value ? 'var(--ok)' : 'var(--muted)') : 'var(--bad)');
  /** Labels go outward, left of the left mark and right of the right one, so they never meet. */
  const side = (at: (x: Dated) => number, x: Dated) => {
    const other = writes.find((o) => o !== x);
    const left = other ? at(x) < at(other) || (at(x) === at(other) && x.value < other.value) : true;
    return left ? ({ dx: -13, anchor: 'end' } as const) : ({ dx: 13, anchor: 'start' } as const);
  };
  const flipped = misordered(writes);
  return (
    <g>
      <line x1={12} x2={g.width - 12} y1={top} y2={top} stroke="var(--border)" />
      <HandText x={12} y={top + 18} size={16} anchor="start">
        {narrow ? 'Only you can see this' : 'True time: only you can see this'}
      </HandText>
      <HandText x={g.width - 12} y={top + 18} size={14} mono anchor="end" color="var(--muted)">
        {`now ${clockText(w.t)}`}
      </HandText>
      {['really happened', 'the stamp says'].map((name, i) => (
        <g key={name}>
          <HandText x={12} y={narrow ? rows[i] + (i ? 38 : -37) : rows[i]} size={14} anchor="start" color="var(--muted)">
            {name}
          </HandText>
          <line x1={g.plot[0] - 40} x2={g.plot[1] + 40} y1={rows[i]} y2={rows[i]} stroke="var(--border)" strokeWidth={1.4} />
        </g>
      ))}
      {writes.map((x) => (
        <g key={x.value}>
          <line x1={px(x.sentAt)} y1={rows[0]} x2={px(x.stamp)} y2={rows[1]} stroke={color(x)} strokeWidth={1.5} strokeDasharray="4 4" />
          {([(o: Dated) => o.sentAt, (o: Dated) => o.stamp] as const).map((at, i) => {
            const s = side(at, x);
            return (
              <g key={i}>
                <Mark server={x.server} x={px(at(x))} y={rows[i]} color={color(x)} hollow={i === 1} />
                <HandText x={px(at(x)) + s.dx} y={rows[i] + (i ? 16 : -13)} size={14} mono anchor={s.anchor} color={color(x)}>
                  {`x = ${x.value}`}
                </HandText>
              </g>
            );
          })}
        </g>
      ))}
      <HandText x={g.width / 2} y={rows[1] + (narrow ? 62 : 40)} size={14} color={flipped ? 'var(--bad)' : 'var(--muted)'}>
        {!writes.length ? 'no writes yet' : flipped ? 'the stamps put these writes in the wrong order' : 'later is to the right'}
      </HandText>
    </g>
  );
}

/** Draws one moment. It holds no state of its own. */
export default function ClocksView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  return (
    <SketchSvg width={g.width} height={g.height} label="Server A and server B, each with its own clock, write to one database that keeps the larger stamp. Below, a true time line shows when each write really happened and what its stamp says.">
      <TimeSync g={g} w={w} />
      <ServerBox g={g} w={w} server={0} />
      <ServerBox g={g} w={w} server={1} />
      <Store g={g} w={w} />
      {([0, 1] as const).map((s) => {
        const x = lastWrite(w, s);
        return x && <Flight key={x.value} g={g} w={w} x={x} />;
      })}
      <Truth g={g} w={w} />
    </SketchSvg>
  );
}
