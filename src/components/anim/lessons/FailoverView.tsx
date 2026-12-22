import { memo } from 'react';
import { HandText, SketchArrow, SketchBox, SketchSvg, seedOf, type Pt } from '../sketch';
import { mainShare, PAUSE_MS, probeAt, STAGES, THRESHOLD, type Call, type Done, type SwitchState, type Who, type World } from './failoverSim.ts';

type Box = { cx: number; cy: number; w: number; h: number };

interface Layout {
  width: number;
  height: number;
  users: Box;
  /** Where the degraded answer is named. */
  sorry: Pt;
  /** Where calls leave and enter the users box. */
  port: Pt;
  router: Box;
  routerLabel: Pt;
  pivot: Pt;
  tips: Record<Who, Pt>;
  /** Control points and end of each rail, from its tip. */
  bend: Record<Who, [Pt, Pt, Pt]>;
  boxes: Record<Who, Box>;
  /** Heights inside a provider box, from its top. Calls wait on the side where the rail comes in. */
  inside: { name: number; status: number; seat: number };
  share: Record<Who, Pt>;
  state: Pt;
  stateAnchor: 'start' | 'middle';
  meter: Pt;
  strip: { title: Pt; label: number; x: number; rows: number[]; step: number; count: number };
}

const WIDE: Layout = {
  width: 720,
  height: 420,
  users: { cx: 52, cy: 150, w: 80, h: 56 },
  port: [92, 150],
  sorry: [62, 196],
  router: { cx: 270, cy: 148, w: 116, h: 124 },
  routerLabel: [262, 102],
  pivot: [242, 150],
  tips: { main: [310, 118], backup: [310, 182] },
  bend: {
    main: [[400, 72], [450, 76], [532, 76]],
    backup: [[400, 232], [450, 238], [532, 238]],
  },
  boxes: { main: { cx: 620, cy: 76, w: 176, h: 112 }, backup: { cx: 620, cy: 238, w: 176, h: 112 } },
  inside: { name: 22, status: 48, seat: 92 },
  share: { main: [420, 28], backup: [430, 264] },
  state: [262, 240],
  stateAnchor: 'middle',
  meter: [262, 294],
  strip: { title: [360, 331], label: 116, x: 134, rows: [352, 376, 400], step: 16, count: 36 },
};

const NARROW: Layout = {
  width: 380,
  height: 500,
  users: { cx: 190, cy: 28, w: 104, h: 40 },
  port: [190, 48],
  sorry: [296, 28],
  router: { cx: 190, cy: 145, w: 152, h: 102 },
  routerLabel: [147, 112],
  pivot: [190, 130],
  tips: { main: [156, 172], backup: [224, 172] },
  bend: {
    main: [[98, 210], [96, 230], [96, 274]],
    backup: [[282, 210], [284, 230], [284, 274]],
  },
  boxes: { main: { cx: 96, cy: 326, w: 176, h: 104 }, backup: { cx: 284, cy: 326, w: 176, h: 104 } },
  inside: { name: 50, status: 78, seat: 20 },
  share: { main: [56, 232], backup: [324, 232] },
  state: [8, 58],
  stateAnchor: 'start',
  meter: [316, 68],
  strip: { title: [190, 408], label: 84, x: 96, rows: [434, 458, 482], step: 14, count: 20 },
};

const NAMES: Record<Who, string> = { main: 'Main provider', backup: 'Backup' };
const TONE: Record<SwitchState, string> = { closed: 'var(--ok)', open: 'var(--bad)', 'half-open': 'var(--warn)', ramp: 'var(--accent)' };

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
const mix = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

function curve(g: Layout, who: Who, steps: number): Pt[] {
  const p0 = g.tips[who];
  const [p1, p2, p3] = g.bend[who];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]) as Pt;
  });
}

/** The path moved sideways, so that calls going out and answers coming back use two tracks. */
function beside(points: Pt[], off: number): Pt[] {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / d) * off, p[1] + ((b[0] - a[0]) / d) * off];
  });
}

/** Half the distance between the outgoing and the returning track. Just enough for two dots to pass. */
const LANE = 6;

/** The users' side of the trip. It ends exactly on the pivot, where the rail tracks start. */
function lane(g: Layout, home = false): Pt[] {
  const near = mix(g.port, g.pivot, 0.85);
  return home ? [g.pivot, ...beside([near, g.port], -LANE)] : [...beside([g.port, near], -LANE), g.pivot];
}

function along(points: Pt[], p: number): Pt {
  const lengths = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1]));
  let d = clamp(p) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (d <= lengths[i]) return mix(points[i], points[i + 1], lengths[i] ? d / lengths[i] : 0);
    d -= lengths[i];
  }
  return points[points.length - 1];
}

/** Where a call waits inside a provider. The place comes from its id, so it never jumps when others leave. */
const seat = (g: Layout, who: Who, id: number): Pt => {
  const b = g.boxes[who];
  return [b.cx - 68 + (id % 9) * 17, b.cy - b.h / 2 + g.inside.seat];
};

function Cross({ at: [x, y], r = 4, color = 'var(--bad)' }: { at: Pt; r?: number; color?: string }) {
  return <path d={`M${x - r} ${y - r} l${2 * r} ${2 * r} m0 ${-2 * r} l${-2 * r} ${2 * r}`} stroke={color} strokeWidth={2.4} strokeLinecap="round" fill="none" />;
}

/** The parts that never change: rails with their sleepers, the users and the router. */
const Track = memo(function Track({ g }: { g: Layout }) {
  return (
    <g>
      {(['main', 'backup'] as const).map((who) => {
        const rail = curve(g, who, 14);
        const outer = beside(rail, 11);
        const inner = beside(rail, -11);
        return (
          <g key={who}>
            <path d={outer.slice(1).map((p, i) => `M${p[0]} ${p[1]} L${inner[i + 1][0]} ${inner[i + 1][1]}`).join(' ')} stroke="var(--border)" strokeWidth={3} strokeLinecap="round" />
            <SketchArrow points={outer} head="none" seed={seedOf(`failover-${who}-a`)} stroke="var(--muted)" />
            <SketchArrow points={inner} head="none" seed={seedOf(`failover-${who}-b`)} stroke="var(--muted)" />
            <SketchArrow points={[g.pivot, g.tips[who]]} head="none" seed={seedOf(`failover-ghost-${who}`)} stroke="var(--muted)" dashed />
          </g>
        );
      })}
      <SketchArrow points={[g.port, g.pivot]} head="none" seed={seedOf('failover-in')} stroke="var(--muted)" />
      <SketchBox {...g.users} seed={seedOf('failover-users')} fill="var(--surface)" />
      <HandText x={g.users.cx} y={g.users.cy} size={18}>
        Users
      </HandText>
      <SketchBox {...g.router} seed={seedOf('failover-router')} />
      <HandText x={g.routerLabel[0]} y={g.routerLabel[1]} size={16}>
        Router
      </HandText>
    </g>
  );
});

const ProviderBox = memo(function ProviderBox({ g, who, broken, limited }: { g: Layout; who: Who; broken: boolean; limited: boolean }) {
  const b = g.boxes[who];
  const color = broken ? 'var(--bad)' : limited ? 'var(--warn)' : 'var(--fg)';
  return (
    <g>
      <SketchBox {...b} seed={seedOf(`failover-${who}`)} stroke={color} dashed={broken} strokeWidth={broken || limited ? 2.2 : 1.4} fill={broken ? 'var(--bad)' : 'var(--surface)'} />
      <HandText x={b.cx} y={b.cy - b.h / 2 + g.inside.name} size={18}>
        {NAMES[who]}
      </HandText>
      <HandText x={b.cx} y={b.cy - b.h / 2 + g.inside.status} size={16} color={broken ? 'var(--bad)' : limited ? 'var(--warn)' : 'var(--muted)'}>
        {broken ? '✗ broken' : limited ? '429: too sudden' : 'healthy'}
      </HandText>
    </g>
  );
});

/** A rail glows as wide as its share of the traffic. */
function Share({ g, who, share, note }: { g: Layout; who: Who; share: number; note: string }) {
  const points = [g.pivot, ...curve(g, who, 14)];
  return (
    <g>
      {share > 0 && (
        <path d={`M${points.map((p) => p.join(' ')).join(' L')}`} fill="none" stroke="var(--accent)" strokeOpacity={0.38} strokeWidth={(4 + 22 * share).toFixed(1)} strokeLinecap="round" strokeLinejoin="round" />
      )}
      <HandText x={g.share[who][0]} y={g.share[who][1]} size={16} color={share > 0 ? 'var(--fg)' : 'var(--muted)'}>
        {note}
      </HandText>
    </g>
  );
}

/** The switch blade. Its angle follows the share for the main provider: backup side at 0, main side at all. */
function Blade({ g, w }: { g: Layout; w: World }) {
  const share = mainShare(w);
  const k = w.guard ? w.sw.was + (share - w.sw.was) * ease((w.t - w.sw.since) / 500) : 1;
  const end = mix(g.tips.backup, g.tips.main, k);
  const color = w.guard ? TONE[w.sw.state] : 'var(--muted)';
  return (
    <g>
      <line x1={g.pivot[0]} y1={g.pivot[1]} x2={end[0].toFixed(1)} y2={end[1].toFixed(1)} stroke={color} strokeWidth={6} strokeLinecap="round" />
      <circle cx={g.pivot[0]} cy={g.pivot[1]} r={7} fill="var(--bg)" stroke={color} strokeWidth={2.5} />
      <circle cx={end[0].toFixed(1)} cy={end[1].toFixed(1)} r={4} fill={color} />
    </g>
  );
}

/** The state of the switch, and what it counts or waits for. */
function Panel({ g, w }: { g: Layout; w: World }) {
  const s = w.sw;
  const [x, y] = g.state;
  const [mx, my] = g.meter;
  const title = !w.guard ? 'No switch' : `Switch: ${s.state === 'ramp' ? 'ramp back' : s.state}`;
  const detail = !w.guard ? 'main first, always' : s.state === 'closed' ? 'failures in a row' : s.state === 'open' ? 'pause, then probe' : s.state === 'half-open' ? 'one probe' : `${STAGES[s.stage].pct}% to main`;
  const left = Math.max(0, probeAt(w) - w.t);
  const ring = 2 * Math.PI * 17;
  return (
    <g>
      <HandText x={x} y={y} size={18} anchor={g.stateAnchor} color={w.guard ? TONE[s.state] : 'var(--muted)'}>
        {title}
      </HandText>
      <HandText x={x} y={y + 24} size={14} anchor={g.stateAnchor} color="var(--muted)">
        {detail}
      </HandText>
      {w.guard &&
        s.state === 'closed' &&
        Array.from({ length: THRESHOLD }, (_, i) => {
          const cx = mx + (i - (THRESHOLD - 1) / 2) * 26;
          return (
            <g key={i}>
              <rect x={cx - 10} y={my - 10} width={20} height={20} rx={5} fill="var(--bg)" stroke={i < s.failures ? 'var(--bad)' : 'var(--muted)'} strokeWidth={1.6} />
              {i < s.failures && <Cross at={[cx, my]} r={5} />}
            </g>
          );
        })}
      {w.guard && (s.state === 'open' || s.state === 'half-open') && (
        <g>
          <circle cx={mx} cy={my} r={17} fill="none" stroke="var(--border)" strokeWidth={5} />
          {s.state === 'open' && (
            <circle cx={mx} cy={my} r={17} fill="none" stroke="var(--warn)" strokeWidth={5} strokeDasharray={`${((ring * left) / PAUSE_MS).toFixed(1)} ${ring.toFixed(1)}`} transform={`rotate(-90 ${mx} ${my})`} />
          )}
          <HandText x={mx} y={my + 1} size={14}>
            {s.state === 'open' ? `${Math.ceil(left / 1000)} s` : '?'}
          </HandText>
        </g>
      )}
      {w.guard &&
        s.state === 'ramp' &&
        [...STAGES.map((x) => x.pct), 100].map((pct, i) => {
          const cx = mx + (i - 1) * 36;
          return (
            <g key={pct}>
              <rect x={cx - 16} y={my + 6} width={32} height={6} rx={3} fill={i <= s.stage ? 'var(--accent)' : 'var(--border)'} />
              <HandText x={cx} y={my - 7} size={14} color={i === s.stage ? 'var(--accent)' : 'var(--muted)'}>
                {`${pct}`}
              </HandText>
            </g>
          );
        })}
    </g>
  );
}

function Label({ at: [x, y], color, children }: { at: Pt; color: string; children: string }) {
  return (
    <HandText x={x} y={y} size={14} color={color} halo>
      {children}
    </HandText>
  );
}

/** One call on its way. Filled: fine. Cross: failed. Ring: it failed once already. Dashed ring: the probe. */
function Dot({ g, c, t }: { g: Layout; c: Call; t: number }) {
  const p = (t - c.from) / (c.at - c.from);
  const bad = c.result === 'error';
  const limited = c.result === 'limit';
  let at: Pt;
  if (c.phase === 'in') at = along(lane(g), p);
  else if (c.phase === 'reply') at = along(lane(g, true), p);
  else {
    const who = c.to!;
    const rail = [g.pivot, ...curve(g, who, 14)];
    const door = rail[rail.length - 1];
    if (c.phase === 'out') at = along([g.pivot, ...beside(rail, who === 'main' ? -LANE : LANE).slice(1, -1), door], p);
    else if (c.phase === 'at') at = mix(door, seat(g, who, c.id), ease((t - c.from) / 180));
    else at = along([seat(g, who, c.id), door, ...beside(rail, who === 'main' ? LANE : -LANE).slice(1, -1).reverse(), g.pivot], p);
  }
  const [x, y] = [+at[0].toFixed(1), +at[1].toFixed(1)];
  const retried = c.failed.length > 0;
  // After it fails, the probe is an ordinary call on its way to the backup.
  const probe = c.probe && !retried && c.phase !== 'reply';
  const gone = c.phase === 'reply' && c.answer === 'none';
  const failing = c.phase === 'back' && (bad || limited);
  const waiting = c.phase === 'at' && bad;
  const color = gone || failing ? 'var(--bad)' : waiting || (c.phase === 'at' && limited) ? 'var(--warn)' : c.phase === 'back' || c.phase === 'reply' ? 'var(--ok)' : 'var(--accent)';
  const hollow = gone || failing || waiting || (c.phase === 'at' && limited);
  return (
    <g>
      {probe && <circle cx={x} cy={y} r={12} fill="none" stroke="var(--warn)" strokeWidth={2} strokeDasharray="4 3" />}
      {retried && !gone && <circle cx={x} cy={y} r={10} fill="none" stroke="var(--warn)" strokeWidth={2} />}
      {gone ? <rect x={x - 7} y={y - 7} width={14} height={14} rx={2} fill="var(--bg)" stroke={color} strokeWidth={2} /> : <circle cx={x} cy={y} r={6} fill={hollow ? 'var(--bg)' : color} stroke={color} strokeWidth={2} />}
      {(failing || gone || waiting) && <Cross at={[x, y]} r={3.5} />}
      {probe && (c.phase === 'out' || c.phase === 'back') && p > 0.3 && p < 0.7 && (
        <Label at={[x, y - 22]} color="var(--warn)">
          probe
        </Label>
      )}
      {limited && c.phase === 'back' && (
        <Label at={[x, y - 20]} color="var(--bad)">
          429
        </Label>
      )}
    </g>
  );
}

/** Where recent calls were answered. New ones slide and fade in from the right. */
function Strip({ g, history, t }: { g: Layout; history: Done[]; t: number }) {
  const { title, label, x, rows, step, count } = g.strip;
  const shown = history.slice(-count);
  const last = shown[shown.length - 1];
  const slide = last ? (1 - ease((t - last.t) / 220)) * step : 0;
  const right = x + (count - 1) * step;
  return (
    <g>
      <HandText x={title[0]} y={title[1]} size={14} color="var(--muted)">
        Answered by, oldest to newest
      </HandText>
      {['main', 'backup', 'try later'].map((name, i) => (
        <g key={name}>
          <line x1={x - 8} y1={rows[i]} x2={right + 8} y2={rows[i]} stroke="var(--border)" strokeWidth={1} />
          <HandText x={label} y={rows[i]} size={14} anchor="end" color={i < 2 ? 'var(--fg)' : shown.some((d) => d.answer === 'none') ? 'var(--bad)' : 'var(--muted)'}>
            {name}
          </HandText>
        </g>
      ))}
      {shown.map((d, i) => {
        const cx = +(right - (shown.length - 1 - i) * step + slide).toFixed(1);
        const cy = rows[d.answer === 'main' ? 0 : d.answer === 'backup' ? 1 : 2];
        return (
          <g key={d.id} opacity={i === shown.length - 1 ? 1 - slide / step : 1}>
            {d.answer === 'none' ? <Cross at={[cx, cy]} r={4.5} /> : <circle cx={cx} cy={cy} r={d.retried ? 3.5 : 5} fill="var(--ok)" />}
            {d.retried && d.answer !== 'none' && <circle cx={cx} cy={cy} r={6.5} fill="none" stroke="var(--warn)" strokeWidth={1.8} />}
          </g>
        );
      })}
    </g>
  );
}

/** Draws one moment. It holds no state of its own. */
export default function FailoverView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const share = mainShare(w);
  const pct = Math.round(share * 100);
  const limited = (who: Who) => w.providers[who].limitedAt > w.t - 1200;
  const retries = share === 1 && w.calls.some((c) => c.to === 'backup' && c.phase !== 'reply');
  const last = w.history[w.history.length - 1];
  // Stays on between two such answers, so that it does not blink.
  const sorry = w.calls.some((c) => c.phase === 'reply' && c.answer === 'none') || (last?.answer === 'none' && w.t - last.t < 600);
  return (
    <SketchSvg width={g.width} height={g.height} label="Users send calls to a router. A switch sends them on one rail to the main provider or on another to the backup.">
      <Share g={g} who="main" share={share} note={`${pct}%`} />
      <Share g={g} who="backup" share={1 - share} note={retries ? 'retries' : `${100 - pct}%`} />
      <Track g={g} />
      <ProviderBox g={g} who="main" broken={w.providers.main.broken} limited={limited('main')} />
      <ProviderBox g={g} who="backup" broken={w.providers.backup.broken} limited={limited('backup')} />
      <Blade g={g} w={w} />
      <Panel g={g} w={w} />
      {w.calls.map((c) => (
        <Dot key={c.id} g={g} c={c} t={w.t} />
      ))}
      {sorry && (
        <Label at={g.sorry} color="var(--bad)">
          {'gets "try later"'}
        </Label>
      )}
      <Strip g={g} history={w.history} t={w.t} />
    </SketchSvg>
  );
}
