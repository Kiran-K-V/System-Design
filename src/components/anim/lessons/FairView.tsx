import { memo } from 'react';
import { HandText, SketchArrow, SketchBox, SketchSvg, seedOf, STROKE, TEXT_SIZES, type Pt } from '../sketch';
import { APPROACH_MS, COST, DEPTHS, FALL_MS, IDS, LEAVE_MS, LEND_MS, NAMES, POOL_DEPTH, SHARES, shown, SPILL_MS, type Drop, type Request, type Spill, type Team, type TeamId, type World } from './fairSim.ts';

interface Layout {
  width: number;
  /** Center and width of each bucket at the full line. The widths keep the 5 to 3 to 2 ratio of the shares. */
  cx: number[];
  w: number[];
  /** Distance between the center of a bucket and its request lanes. */
  lane: number[];
  /** Own drips fall this far left of the center and borrowed drops this far right, so the letter stays clear. */
  drip: number;
  /** How far past the right wall a lost token falls. */
  spill: number;
  /** Width of each team box. */
  team: number[];
}
const WIDE: Layout = { width: 720, cx: [162, 427, 622], w: [220, 132, 88], lane: [50, 34, 24], drip: 20, spill: 18, team: [92, 80, 70] };
const NARROW: Layout = { width: 380, cx: [90, 232, 335], w: [150, 90, 60], lane: [38, 27, 21], drip: 16, spill: 9, team: [82, 74, 65] };

const HEIGHT = 528;
const PIPE = 40;
const NOZZLE = 58;
const RIM = 90;
/** The overflow opening in the walls, and the channel that joins the openings, span these heights. */
const OPEN_TOP = 103;
const OPEN_BOTTOM = 121;
/** The surface of a full bucket. It stands inside the opening, so one more token runs out. */
const FULL = 112;
const BOTTOM = 236;
const FLOOR = 256;
const DOOR = 247;
const TEAM = 336;
const TEAM_H = 40;
const PROVIDER = 396;
const PROVIDER_H = 32;
const STATS = 432;
/** The walls lean in by this much at the bottom. */
const TAPER = 6;
const TOKEN = 18;
/** Share of LEND_MS that a lent token spends in the channel, and the time between the head and the tail of its stream. */
const IN_CHANNEL = 0.7;
const STREAM_MS = 240;

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const unit = (from: number, to: number, t: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (p: number) => p * p * (3 - 2 * p);
const f = (n: number) => n.toFixed(1);

interface Tub {
  left: number;
  right: number;
  depth: number;
}
const tubOf = (g: Layout, i: TeamId): Tub => ({ left: g.cx[i] - g.w[i] / 2, right: g.cx[i] + g.w[i] / 2, depth: DEPTHS[i] });
const insetAt = (y: number) => (TAPER * (y - FULL)) / (BOTTOM - FULL);
const poolTub = (g: Layout): Tub => ({ left: tubOf(g, 0).left, right: tubOf(g, 2).right, depth: POOL_DEPTH });
const surfaceY = (tokens: number, depth: number) => BOTTOM - (tokens / depth) * (BOTTOM - FULL);

/** A drop of water with its point up. */
function DropShape({ x, y, color, hollow }: { x: number; y: number; color: string; hollow?: boolean }) {
  return (
    <path
      d="M0 -8 C2 -4 4.5 -1.5 4.5 1.5 A4.5 4.5 0 1 1 -4.5 1.5 C-4.5 -1.5 -2 -4 0 -8Z"
      transform={`translate(${f(x)} ${f(y)})`}
      fill={hollow ? 'var(--bg)' : color}
      stroke={color}
      strokeWidth={hollow ? 2 : 1}
    />
  );
}

const Tap = memo(function Tap({ g }: { g: Layout }) {
  return (
    <g>
      <SketchBox cx={(g.cx[0] + g.cx[2]) / 2 - g.drip} cy={PIPE} w={g.cx[2] - g.cx[0] + 24} h={12} r={6} seed={seedOf(`fair-pipe-${g.width}`)} fill="var(--accent)" />
      {IDS.map((i) => (
        <g key={i}>
          <SketchBox cx={g.cx[i] - g.drip} cy={(PIPE + NOZZLE) / 2 + 4} w={14} h={NOZZLE - PIPE - 4} r={3} seed={seedOf(`fair-nozzle-${g.width}-${i}`)} fill="var(--accent)" />
          <HandText x={g.cx[i] - g.drip + 14} y={NOZZLE} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
            {`${SHARES[i]}/s`}
          </HandText>
        </g>
      ))}
      <HandText x={g.width / 2} y={16} size={TEXT_SIZES.label}>
        Limit to share: 10 tokens per second
      </HandText>
    </g>
  );
});

/** The walls of one bucket, with overflow openings and a mark for every request it can hold. */
const Walls = memo(function Walls({ left, right, depth, id, openLeft, lip }: Tub & { id: string; openLeft?: boolean; lip: number }) {
  const seed = seedOf(`fair-${id}-${left}`);
  const side = (x: number, sign: 1 | -1, open: boolean, n: number) => {
    const at = (y: number): Pt => [x + sign * insetAt(y), y];
    const pieces = open ? [[at(RIM), at(OPEN_TOP)], [at(OPEN_BOTTOM), at(BOTTOM)]] : [[at(RIM), at(BOTTOM)]];
    return pieces.map((points, k) => <SketchArrow key={`${n}-${k}`} head="none" strokeWidth={STROKE.emphasis} points={points} seed={seed + n + k} />);
  };
  return (
    <g>
      {side(left, 1, !!openLeft, 0)}
      <SketchArrow head="none" strokeWidth={STROKE.emphasis} points={[[left + TAPER, BOTTOM], [right - TAPER, BOTTOM]]} seed={seed + 2} />
      {side(right, -1, true, 3)}
      {lip > 0 && <SketchArrow head="none" strokeWidth={STROKE.emphasis} points={[[right, OPEN_BOTTOM], [right + lip, OPEN_BOTTOM + 3]]} seed={seed + 5} />}
      {Array.from({ length: depth / COST - 1 }, (_, k) => {
        const y = surfaceY((k + 1) * COST, depth);
        const x = left + insetAt(y);
        return <line key={k} x1={x + 1} x2={x + 9} y1={y} y2={y} stroke="var(--muted)" strokeWidth={1.2} />;
      })}
    </g>
  );
});

function Liquid({ tub, tokens }: { tub: Tub; tokens: number }) {
  if (tokens < 0.05) return null;
  const y = surfaceY(tokens, tub.depth);
  const inset = insetAt(y);
  const [a, b] = [tub.left + inset, tub.right - inset];
  const surface = `M${f(a)} ${f(y)} Q${f(lerp(a, b, 0.25))} ${f(y - 2.5)} ${f(lerp(a, b, 0.5))} ${f(y)} T${f(b)} ${f(y)}`;
  return (
    <g>
      <path d={`${surface} L${tub.right - TAPER} ${BOTTOM} L${tub.left + TAPER} ${BOTTOM} Z`} fill="color-mix(in srgb, var(--accent) 24%, var(--bg))" />
      <path d={surface} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" />
    </g>
  );
}

/** The open channel that joins the overflow openings. It has one outlet above each bucket. */
const Channel = memo(function Channel({ g }: { g: Layout }) {
  const from = g.cx[0] + g.drip - 12;
  const to = g.cx[2] + g.drip + 12;
  const seed = seedOf(`fair-channel-${g.width}`);
  return (
    <g>
      <rect x={from} y={OPEN_TOP} width={to - from} height={OPEN_BOTTOM - OPEN_TOP} fill="color-mix(in srgb, var(--warn) 12%, var(--bg))" />
      <SketchArrow head="none" stroke="var(--warn)" strokeWidth={STROKE.emphasis} points={[[from, OPEN_BOTTOM], [to, OPEN_BOTTOM]]} seed={seed} />
      <SketchArrow head="none" stroke="var(--warn)" strokeWidth={STROKE.emphasis} points={[[from, OPEN_TOP], [from, OPEN_BOTTOM]]} seed={seed + 1} />
      <SketchArrow head="none" stroke="var(--warn)" strokeWidth={STROKE.emphasis} points={[[to, OPEN_TOP], [to, OPEN_BOTTOM]]} seed={seed + 2} />
      {IDS.map((i) => (
        <SketchBox key={i} cx={g.cx[i] + g.drip} cy={OPEN_BOTTOM + 4} w={14} h={8} r={2} stroke="var(--warn)" fill="var(--warn)" seed={seed + 3 + i} />
      ))}
      <HandText x={(g.cx[0] + g.w[0] / 2 + g.cx[1] - g.w[1] / 2) / 2} y={78} size={TEXT_SIZES.note} color="var(--warn)">
        {g === WIDE ? 'overflow channel' : 'overflow'}
      </HandText>
    </g>
  );
});

/** A lent token: a stretch of stream in the channel, then a drop below the outlet of the borrower. */
function LentView({ g, d, lender, end, t }: { g: Layout; d: Drop; lender: TeamId; end: number; t: number }) {
  const exit = g.cx[lender] + (d.team > lender ? 1 : -1) * (g.w[lender] / 2 - 6);
  const outlet = g.cx[d.team] + g.drip;
  const channelEnd = d.from + (d.at - d.from) * IN_CHANNEL;
  const head = lerp(exit, outlet, unit(d.from, channelEnd, t));
  const tail = lerp(exit, outlet, unit(d.from, channelEnd, t - STREAM_MS));
  const p = unit(channelEnd, d.at, t);
  return (
    <g>
      {Math.abs(head - tail) > 0.5 && <path d={`M${f(tail)} ${FULL + 2}H${f(head)}`} stroke="var(--warn)" strokeWidth={9} strokeLinecap="round" />}
      {p > 0 && <DropShape x={outlet} y={lerp(OPEN_BOTTOM - 2, Math.max(OPEN_BOTTOM - 2, end), p * p)} color="var(--warn)" />}
    </g>
  );
}

function DropView({ g, d, w }: { g: Layout; d: Drop; w: World }) {
  const shared = w.mode === 'shared';
  const tub = shared ? poolTub(g) : tubOf(g, d.team);
  const level = shared ? w.pool : w.teams[d.team].water;
  const end = surfaceY(shown(level, w.t), tub.depth) - 4;
  if (d.lender !== null) return <LentView g={g} d={d} lender={d.lender} end={end} t={w.t} />;
  const p = unit(d.from, d.at, w.t);
  return <DropShape x={g.cx[d.team] - g.drip} y={lerp(NOZZLE + 6, end, p * p)} color="var(--accent)" />;
}

/** A lost token runs out of the right opening and lands on the floor. */
function SpillView({ g, s, t }: { g: Layout; s: Spill; t: number }) {
  const tub = s.team === null ? poolTub(g) : tubOf(g, s.team);
  const p = unit(s.from, s.at, t);
  const fall = unit(0, 0.75, p);
  if (p >= 0.75) {
    const q = unit(0.75, 1, p);
    return <ellipse cx={tub.right + g.spill} cy={FLOOR} rx={4 + 8 * q} ry={2.5} fill="none" stroke="var(--bad)" strokeWidth={1.5} opacity={1 - q} />;
  }
  return <DropShape x={tub.right - 6 + (g.spill + 6) * Math.min(1, fall * 2.5)} y={lerp(FULL, FLOOR - 4, fall * fall)} color="var(--bad)" hollow />;
}

function Token({ x, y, color, tokens, opacity = 1 }: { x: number; y: number; color: string; tokens: boolean; opacity?: number }) {
  return (
    <g transform={`translate(${f(x)} ${f(y)})`} opacity={opacity}>
      <rect x={-TOKEN / 2} y={-TOKEN / 2} width={TOKEN} height={TOKEN} rx={4} fill="var(--bg)" stroke={color} strokeWidth={2} />
      {Array.from({ length: COST }, (_, k) => (
        <circle key={k} cx={k % 2 ? 3.6 : -3.6} cy={k < 2 ? -3.6 : 3.6} r={2.4} fill={tokens ? color : 'none'} stroke={tokens ? color : 'var(--muted)'} strokeWidth={0.8} />
      ))}
    </g>
  );
}

function RequestView({ g, r, t }: { g: Layout; r: Request; t: number }) {
  const inX = g.cx[r.team] - g.lane[r.team];
  const outX = g.cx[r.team] + g.lane[r.team];
  if (r.ok === null) {
    const p = unit(r.from, r.decide, t);
    return <Token x={inX} y={lerp(TEAM - TEAM_H / 2 + TOKEN / 2, DOOR, p)} color="var(--fg)" tokens={false} />;
  }
  const p = unit(r.decide, r.decide + LEAVE_MS, t);
  if (r.ok) {
    // It dips into the bucket, fills with tokens, and goes down to the provider.
    const dip = unit(0, 0.45, p);
    const down = unit(0.45, 1, p);
    const x = lerp(inX, outX, ease(dip));
    const y = down > 0 ? lerp(DOOR, PROVIDER - PROVIDER_H / 2 + TOKEN / 2, down * down) : DOOR - Math.sin(dip * Math.PI) * 26;
    return <Token x={x} y={y} color="var(--ok)" tokens={dip >= 0.5} />;
  }
  // Out to the side first, so that it does not cover the requests that come after it.
  const aside = unit(0, 0.45, p);
  const x = inX - 28 * aside * (2 - aside);
  const y = lerp(DOOR, TEAM - TEAM_H / 2 - TOKEN / 2, p * p);
  const opacity = 1 - unit(0.7, 1, p);
  return (
    <g>
      <Token x={x} y={y} color="var(--bad)" tokens={false} opacity={opacity} />
      <path d={`M${f(x - 6)} ${f(y - 6)}l12 12m0 -12l-12 12`} stroke="var(--bad)" strokeWidth={2.8} strokeLinecap="round" opacity={opacity} />
    </g>
  );
}

const Provider = memo(function Provider({ g }: { g: Layout }) {
  const left = tubOf(g, 0).left;
  const right = tubOf(g, 2).right;
  return (
    <g>
      <SketchBox cx={(left + right) / 2} cy={PROVIDER} w={right - left} h={PROVIDER_H} r={8} seed={seedOf(`fair-provider-${g.width}`)} fill="var(--surface)" />
      <HandText x={(left + right) / 2} y={PROVIDER} size={TEXT_SIZES.label}>
        Model provider
      </HandText>
    </g>
  );
});

const DEMAND_WORD = { quiet: 'quiet', normal: 'normal', surge: 'surging' };

const teamX = (g: Layout, i: TeamId) => g.cx[i] + 5 - g.team[i] / 2;

const TeamBox = memo(function TeamBox({ g, i }: { g: Layout; i: TeamId }) {
  return <SketchBox cx={teamX(g, i)} cy={TEAM} w={g.team[i]} h={TEAM_H} r={8} seed={seedOf(`fair-team-${g.width}-${i}`)} fill="var(--surface)" />;
});

function TeamView({ g, i, w }: { g: Layout; i: TeamId; w: World }) {
  const { demand, refusedAt } = w.teams[i];
  return (
    <g>
      <TeamBox g={g} i={i} />
      <HandText x={teamX(g, i)} y={TEAM - 8} size={TEXT_SIZES.label} color={w.t - refusedAt < 1200 ? 'var(--bad)' : 'var(--fg)'}>
        {`Team ${NAMES[i]}`}
      </HandText>
      <HandText x={teamX(g, i)} y={TEAM + 10} size={TEXT_SIZES.note} color={demand === 'surge' ? 'var(--fg)' : 'var(--muted)'}>
        {DEMAND_WORD[demand]}
      </HandText>
    </g>
  );
}

function Stats({ x, team, lend, narrow }: { x: number; team: Team; lend: boolean; narrow: boolean }) {
  const rows = [
    { text: `✓ ${team.sent} sent`, color: 'var(--ok)' },
    { text: `✕ ${team.refused} ${narrow ? 'away' : 'turned away'}`, color: team.refused ? 'var(--bad)' : 'var(--muted)' },
    ...(lend ? [{ text: `${team.lent} lent`, color: team.lent ? 'var(--warn)' : 'var(--muted)' }, { text: `${team.borrowed} borrowed`, color: team.borrowed ? 'var(--warn)' : 'var(--muted)' }] : []),
  ];
  return rows.map((row, k) => (
    <HandText key={k} x={x} y={STATS + k * 19} size={TEXT_SIZES.note} color={row.color}>
      {row.text}
    </HandText>
  ));
}

export default function FairView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const t = w.t;
  const lend = w.mode === 'lend';
  const pool = poolTub(g);
  const lip = g.spill - 5;
  return (
    <SketchSvg width={g.width} height={HEIGHT} label="A tap drips tokens into the buckets of teams A, B and C. Requests rise from each team, take tokens from a bucket and go to the model provider, or are turned away. When lending is on, a channel carries the overflow of full buckets to teams that want more.">
      {lend && <Channel g={g} />}
      {w.mode === 'shared' ? (
        <g>
          <Liquid tub={pool} tokens={shown(w.pool, t)} />
          <Walls {...pool} id="pool" lip={lip} />
          <HandText x={(g.cx[0] + g.cx[1]) / 2 - g.drip} y={168} size={TEXT_SIZES.heading} halo>
            {narrow ? 'one bucket\nfor all' : 'one bucket for all'}
          </HandText>
        </g>
      ) : (
        IDS.map((i) => (
          <g key={i}>
            <Liquid tub={tubOf(g, i)} tokens={shown(w.teams[i].water, t)} />
            <Walls {...tubOf(g, i)} id={NAMES[i]} openLeft={lend && i > 0} lip={lend && i < 2 ? 0 : lip} />
            <HandText x={g.cx[i]} y={176} size={TEXT_SIZES.title} halo>
              {NAMES[i]}
            </HandText>
          </g>
        ))
      )}
      <Tap g={g} />
      {w.drops.map((d) => (
        <DropView key={d.id} g={g} d={d} w={w} />
      ))}
      {w.spills.map((s) => (
        <SpillView key={s.id} g={g} s={s} t={t} />
      ))}
      {w.requests.map((r) => (
        <RequestView key={r.id} g={g} r={r} t={t} />
      ))}
      <Provider g={g} />
      {IDS.map((i) => (
        <g key={i}>
          <TeamView g={g} i={i} w={w} />
          <Stats x={g.cx[i]} team={w.teams[i]} lend={lend} narrow={narrow} />
        </g>
      ))}
      <HandText x={g.width / 2} y={HEIGHT - 12} size={TEXT_SIZES.note} color={w.thrown ? 'var(--bad)' : 'var(--muted)'}>
        {`thrown away: ${w.thrown} tokens`}
      </HandText>
    </SketchSvg>
  );
}
