import { HandText, SketchArrow, SketchBox, SketchSvg, seedOf, type Pt } from '../sketch';
import { ANSWERS, busy, MARK_MS, probeAt, RESET_MS, THREADS, THRESHOLD, TIMEOUT_MS, type Kind, type Mark, type Request, type State, type World } from './breakerSim.ts';

type P = readonly [number, number];

interface Layout {
  width: number;
  height: number;
  /** Where new requests come in, and a point they pass so that they cross no text. */
  door: P;
  bend: P[];
  caller: { x: number; y: number; w: number; h: number };
  slot: { x: number; y: number; w: number; h: number; cols: number; dx: number; dy: number };
  /** The wire: out of the caller, the two ends of the switch, into the dependency. */
  exit: P;
  s1: P;
  s2: P;
  entry: P;
  dep: { x: number; y: number; w: number; h: number };
  /** Places for calls inside the dependency, one per thread. */
  park: { x: number; y: number; cols: number; dx: number; dy: number };
  /** The state map: closed and open `dx` to each side of `x`, half-open below them. */
  map: { x: number; y: number; dx: number; drop: number };
  panel: { x: number; label: number; row: number };
  strip: { x: number; y: number; step: number };
}

const WIDE: Layout = {
  width: 720,
  height: 340,
  door: [14, 154],
  bend: [],
  caller: { x: 28, y: 8, w: 250, h: 252 },
  slot: { x: 36, y: 66, w: 112, h: 40, cols: 2, dx: 122, dy: 47 },
  exit: [278, 154],
  s1: [385, 154],
  s2: [449, 154],
  entry: [556, 154],
  dep: { x: 556, y: 58, w: 156, h: 190 },
  park: { x: 592, y: 160, cols: 4, dx: 28, dy: 28 },
  map: { x: 414, y: 24, dx: 90, drop: 66 },
  panel: { x: 417, label: 196, row: 220 },
  strip: { x: 135, y: 314, step: 30 },
};
const NARROW: Layout = {
  width: 360,
  height: 600,
  door: [318, 22],
  // Down the free right side of the caller, then into the threads below its name.
  bend: [[318, 88]],
  caller: { x: 6, y: 42, w: 348, h: 152 },
  slot: { x: 14, y: 98, w: 78, h: 40, cols: 4, dx: 85, dy: 46 },
  exit: [72, 194],
  s1: [72, 234],
  s2: [72, 290],
  entry: [72, 412],
  dep: { x: 6, y: 412, w: 348, h: 104 },
  park: { x: 82, y: 494, cols: 8, dx: 28, dy: 28 },
  map: { x: 236, y: 220, dx: 82, drop: 66 },
  panel: { x: 236, label: 328, row: 352 },
  strip: { x: 22, y: 576, step: 21 },
};

const slotAt = (g: Layout, i: number): P => [g.slot.x + (i % g.slot.cols) * g.slot.dx, g.slot.y + Math.floor(i / g.slot.cols) * g.slot.dy];
const shapeHome = (g: Layout, i: number): P => {
  const [x, y] = slotAt(g, i);
  return [x + 16, y + g.slot.h / 2];
};
const parkAt = (g: Layout, i: number): P => [g.park.x + (i % g.park.cols) * g.park.dx, g.park.y + Math.floor(i / g.park.cols) * g.park.dy];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** The point a share `p` of the way along a path. */
function along(points: P[], p: number): P {
  const lengths = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1]));
  let d = clamp(p) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (d <= lengths[i]) {
      const k = lengths[i] ? d / lengths[i] : 0;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * k, points[i][1] + (points[i + 1][1] - points[i][1]) * k];
    }
    d -= lengths[i];
  }
  return points[points.length - 1];
}

/** Round: needs the dependency. Square: needs only the caller. */
function Shape({ kind, at: [x, y], color, hollow = false, r = 7 }: { kind: Kind; at: P; color: string; hollow?: boolean; r?: number }) {
  const paint = { fill: hollow ? 'var(--bg)' : color, stroke: color, strokeWidth: 1.8 };
  return kind === 'dep' ? (
    <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r={r} {...paint} />
  ) : (
    <rect x={(x - r + 0.5).toFixed(1)} y={(y - r + 0.5).toFixed(1)} width={2 * r - 1} height={2 * r - 1} rx={1.5} {...paint} />
  );
}

function Cross({ at: [x, y], r = 6, color = 'var(--bad)' }: { at: P; r?: number; color?: string }) {
  return <path d={`M${x - r} ${y - r} l${2 * r} ${2 * r} m0 ${-2 * r} l${-2 * r} ${2 * r}`} stroke={color} strokeWidth={2.5} strokeLinecap="round" fill="none" />;
}

/** One thread and the request that holds it. The bar is the time held: a full bar is the timeout. */
function Thread({ g, i, r, mark, t }: { g: Layout; i: number; r?: Request; mark?: Mark; t: number }) {
  const [x, y] = slotAt(g, i);
  const { w, h } = g.slot;
  const held = r ? t - r.start : 0;
  const slow = held > 1000;
  const color = slow ? 'var(--warn)' : 'var(--accent)';
  const bar = w - 40;
  const come = r ? clamp(held / 150) : 1;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={r ? 'var(--surface)' : 'none'} stroke={r ? color : 'var(--border)'} strokeWidth={1.4} strokeDasharray={r ? undefined : '5 5'} />
      {r && (
        <>
          <Shape kind={r.kind} at={along([g.door, ...g.bend, shapeHome(g, i)], come)} color={color} />
          <rect x={x + 30} y={y + h / 2 - 4} width={bar} height={8} rx={4} fill="none" stroke="var(--border)" />
          <rect x={x + 30} y={y + h / 2 - 4} width={(bar * clamp(held / TIMEOUT_MS)).toFixed(1)} height={8} rx={4} fill={color} />
        </>
      )}
      {mark && (mark.why === 'timeout' || mark.why === 'error') && <Cross at={[x + w - 12, y + 10]} />}
    </g>
  );
}

function Flight({ g, r, t }: { g: Layout; r: Request; t: number }) {
  if (r.phase === 'own') return null;
  // The thread keeps its shape while the call is away, so the call starts at the edge of the caller.
  const park = parkAt(g, r.thread);
  // On a phone the wire enters from above, so a call goes down first and then across, below the labels.
  const turn: P[] = g.s1[0] === g.s2[0] ? [[g.entry[0], park[1]]] : [];
  const path: P[] = [g.exit, g.s1, g.s2, g.entry, ...turn, park];
  const p = clamp((t - r.from) / (r.at - r.from));
  const at = r.phase === 'out' ? along(path, p) : r.phase === 'back' ? along([...path].reverse(), p) : park;
  const stuck = r.at === Infinity;
  const vertical = g.s1[0] === g.s2[0];
  const color = r.phase === 'back' ? (r.ok ? 'var(--ok)' : 'var(--bad)') : stuck ? 'var(--warn)' : 'var(--accent)';
  return (
    <g>
      {r.probe && <circle cx={at[0].toFixed(1)} cy={at[1].toFixed(1)} r={12} fill="none" stroke="var(--warn)" strokeWidth={2} strokeDasharray="4 3" />}
      <Shape kind="dep" at={at} color={color} />
      {r.probe && r.phase !== 'at' && Math.hypot(at[0] - g.exit[0], at[1] - g.exit[1]) > 30 && (
        <HandText x={at[0] - (vertical ? 40 : 0)} y={vertical ? Math.min(at[1], g.dep.y - 14) : at[1] + 24} size={14} color="var(--warn)" halo>
          probe
        </HandText>
      )}
    </g>
  );
}

/** A request that got no thread bounces off the door. A call that the breaker refused bounces off the switch. */
function Bounce({ g, m, t }: { g: Layout; m: Mark; t: number }) {
  const k = (t - m.t) / MARK_MS;
  if (k < 0 || k >= 1) return null;
  if (m.why === 'refused') {
    const at = along([g.exit, g.s1, g.exit], k);
    return (
      <g opacity={(1 - k * 0.5).toFixed(2)}>
        <Shape kind={m.kind} at={at} color="var(--bad)" hollow />
        <Cross at={at} r={4} />
      </g>
    );
  }
  if (m.why !== 'nothread') return null;
  const at: P = [g.door[0], g.door[1] - 14 * Math.sin(Math.PI * k)];
  return (
    <g opacity={(1 - k * 0.5).toFixed(2)}>
      <Shape kind={m.kind} at={at} color="var(--bad)" hollow />
      <Cross at={at} r={4} />
    </g>
  );
}

function Switch({ g, w }: { g: Layout; w: World }) {
  const b = w.breaker;
  const vertical = g.s1[0] === g.s2[0];
  const length = Math.hypot(g.s2[0] - g.s1[0], g.s2[1] - g.s1[1]);
  const [from, to] = !b.on ? [0, 0] : b.state === 'open' ? [24, 36] : b.state === 'half-open' ? [36, 18] : [0, 0];
  const a = ((from + (to - from) * clamp((w.t - b.since) / 200)) * Math.PI) / 180;
  const end: P = vertical ? [g.s1[0] + length * Math.sin(a), g.s1[1] + length * Math.cos(a)] : [g.s1[0] + length * Math.cos(a), g.s1[1] - length * Math.sin(a)];
  const color = !b.on ? 'var(--muted)' : b.state === 'closed' ? 'var(--ok)' : b.state === 'open' ? 'var(--bad)' : 'var(--warn)';
  return (
    <g>
      <line x1={g.s1[0]} y1={g.s1[1]} x2={end[0].toFixed(1)} y2={end[1].toFixed(1)} stroke={color} strokeWidth={b.on ? 4 : 2} strokeLinecap="round" />
      {b.on &&
        [g.s1, g.s2].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.5} fill="var(--bg)" stroke={color} strokeWidth={2} />)}
    </g>
  );
}

const STATE_COLOR: Record<State, string> = { closed: 'var(--ok)', open: 'var(--bad)', 'half-open': 'var(--warn)' };

/** The three states and what moves the breaker between them. The present state is lit, and so are its ways out. */
function StateMap({ g, w }: { g: Layout; w: World }) {
  const { x, y, dx, drop } = g.map;
  const now = w.breaker.on ? w.breaker.state : null;
  const box = (state: State, cx: number, cy: number, width: number) => {
    const lit = now === state;
    return (
      <g key={state}>
        <SketchBox cx={cx} cy={cy} w={width} h={28} r={8} seed={seedOf(`breaker-map-${state}`)} stroke={lit ? STATE_COLOR[state] : 'var(--border)'} strokeWidth={lit ? 2.2 : 1.4} fill={lit ? STATE_COLOR[state] : 'var(--bg)'} />
        <HandText x={cx} y={cy + 1} size={16} color={lit ? 'var(--fg)' : 'var(--muted)'}>
          {state}
        </HandText>
      </g>
    );
  };
  const way = (from: State, points: Pt[], at: Pt, anchor: 'start' | 'middle' | 'end', label: string) => {
    const lit = now === from;
    return (
      <g key={label}>
        <SketchArrow points={points} seed={seedOf(`breaker-way-${label}`)} stroke={lit ? 'var(--fg)' : 'var(--muted)'} strokeWidth={lit ? 2.2 : 1.4} />
        <HandText x={at[0]} y={at[1]} size={14} anchor={anchor} color={lit ? 'var(--fg)' : 'var(--muted)'}>
          {label}
        </HandText>
      </g>
    );
  };
  const low = y + drop;
  return (
    <g>
      {way('closed', [[x - dx + 36, y], [x + dx - 36, y]], [x, y - 12], 'middle', `${THRESHOLD} failures`)}
      {way('open', [[x + dx, y + 16], [x + 44, low]], [x + dx - 19, y + 54], 'start', 'wait over')}
      {way('half-open', [[x - 40, low], [x - dx, y + 16]], [x - dx + 19, y + 54], 'end', 'probe ok')}
      {way('half-open', [[x + 21, low - 16], [x + dx - 30, y + 16]], [x + 34, y + 30], 'end', 'probe fails')}
      {box('closed', x - dx, y, 68)}
      {box('open', x + dx, y, 68)}
      {box('half-open', x, low, 84)}
    </g>
  );
}

/** What the breaker counts, and what it waits for. */
function Panel({ g, w }: { g: Layout; w: World }) {
  const b = w.breaker;
  const { x, label, row } = g.panel;
  if (!b.on)
    return (
      <HandText x={x} y={label} size={16} color="var(--muted)">
        no breaker
      </HandText>
    );
  const left = probeAt(w) - w.t;
  return (
    <g>
      <HandText x={x} y={label} size={14} color="var(--muted)">
        failures in a row
      </HandText>
      {Array.from({ length: THRESHOLD }, (_, i) => {
        const cx = x + (i - (THRESHOLD - 1) / 2) * 24;
        return (
          <g key={i}>
            <rect x={cx - 9} y={row - 9} width={18} height={18} rx={4} fill="none" stroke={i < b.failures ? 'var(--bad)' : 'var(--border)'} strokeWidth={1.4} />
            {i < b.failures && <Cross at={[cx, row]} r={4.5} />}
          </g>
        );
      })}
      {b.state !== 'closed' && (
        <HandText x={x} y={row + 24} size={14} color={STATE_COLOR[b.state]}>
          {b.state === 'open' ? `probe in ${(Math.max(0, left) / 1000).toFixed(1)} s` : b.probing ? 'testing with one call' : 'waiting for a call'}
        </HandText>
      )}
      {b.state === 'open' && (
        <>
          <rect x={x - 60} y={row + 37} width={120} height={10} rx={5} fill="none" stroke="var(--border)" />
          <rect x={x - 60} y={row + 37} width={(120 * clamp(1 - left / RESET_MS)).toFixed(1)} height={10} rx={5} fill="var(--warn)" />
        </>
      )}
    </g>
  );
}

/** Draws one moment. It holds no state of its own. */
export default function BreakerView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const { caller, dep } = g;
  const full = busy(w) === THREADS;
  const stuck = w.requests.filter((r) => r.at === Infinity).length;
  const live = w.marks.filter((m) => m.t > w.t - MARK_MS);
  return (
    <SketchSvg width={g.width} height={g.height} label={`A caller with eight threads, a wire with a circuit breaker switch, and a dependency. ${w.breaker.on ? `The breaker is ${w.breaker.state}.` : 'There is no breaker.'}`}>
      <SketchBox cx={caller.x + caller.w / 2} cy={caller.y + caller.h / 2} w={caller.w} h={caller.h} seed={seedOf('breaker-caller')} stroke={full ? 'var(--bad)' : 'var(--fg)'} />
      <HandText x={narrow ? caller.x + 10 : caller.x + caller.w / 2} y={caller.y + 19} size={18} anchor={narrow ? 'start' : 'middle'}>
        Caller
      </HandText>
      <HandText x={narrow ? caller.x + 10 : caller.x + caller.w / 2} y={caller.y + 40} size={14} anchor={narrow ? 'start' : 'middle'} color={full ? 'var(--bad)' : 'var(--muted)'}>
        {full ? 'no free thread' : `${busy(w)} of ${THREADS} threads busy`}
      </HandText>
      {narrow ? (
        <HandText x={g.door[0] - 18} y={g.door[1]} size={14} anchor="end" color="var(--muted)">
          new requests
        </HandText>
      ) : (
        <HandText x={g.door[0]} y={g.door[1] - 34} size={14} color="var(--muted)">
          new
        </HandText>
      )}

      <line x1={g.exit[0]} y1={g.exit[1]} x2={g.s1[0]} y2={g.s1[1]} stroke="var(--muted)" strokeWidth={2} />
      <line x1={g.s2[0]} y1={g.s2[1]} x2={g.entry[0]} y2={g.entry[1]} stroke="var(--muted)" strokeWidth={2} />
      <Switch g={g} w={w} />
      <StateMap g={g} w={w} />
      <Panel g={g} w={w} />

      <SketchBox cx={dep.x + dep.w / 2} cy={dep.y + dep.h / 2} w={dep.w} h={dep.h} seed={seedOf('breaker-dep')} stroke={w.hung ? 'var(--bad)' : 'var(--fg)'} dashed={w.hung} />
      <HandText x={dep.x + dep.w / 2 + (narrow ? 30 : 0)} y={dep.y + 24} size={18}>
        Dependency
      </HandText>
      <HandText x={dep.x + dep.w / 2 + (narrow ? 30 : 0)} y={dep.y + 50} size={14} color={w.hung ? 'var(--bad)' : 'var(--muted)'}>
        {w.hung ? (stuck ? `hung: ${stuck} stuck` : 'hung') : w.blip ? 'about to fail once' : 'healthy'}
      </HandText>

      {Array.from({ length: THREADS }, (_, i) => (
        <Thread key={i} g={g} i={i} t={w.t} r={w.requests.find((r) => r.thread === i)} mark={[...live].reverse().find((m) => m.thread === i)} />
      ))}
      {w.requests.map((r) => (
        <Flight key={r.id} g={g} r={r} t={w.t} />
      ))}
      {live.map((m) => (
        <Bounce key={`${m.t}-${m.kind}-${m.thread}`} g={g} m={m} t={w.t} />
      ))}

      <HandText x={g.width / 2} y={g.strip.y - 30} size={14} color="var(--muted)">
        {`last ${ANSWERS} answers, newest on the right`}
      </HandText>
      {w.answers.map((a, i) => {
        const at: P = [g.strip.x + (i + ANSWERS - w.answers.length) * g.strip.step, g.strip.y];
        const ok = a.why === 'ok';
        return (
          <g key={i}>
            <Shape kind={a.kind} at={at} color={ok ? 'var(--ok)' : 'var(--bad)'} hollow={!ok} r={7} />
            {!ok && <Cross at={at} r={4} />}
          </g>
        );
      })}
    </SketchSvg>
  );
}
