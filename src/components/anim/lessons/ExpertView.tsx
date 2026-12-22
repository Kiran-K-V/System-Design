import { memo } from 'react';
import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { copyOn, EXPERTS, GPUS, gpuName, HOLD_MS, HOT, KEPT, MOVE_MS, PER_GPU, PLACES, ROUTE_MS, stepMsFor, TRAVEL_MS, WORK_MS, type Token, type World } from './expertSim.ts';

type XY = readonly [number, number];

interface Layout {
  width: number;
  height: number;
  narrow: boolean;
  /** Center of each GPU column. */
  col: (g: number) => number;
  boxW: number;
  /** Home place of a token, relative to its column. */
  tray: (slot: number) => XY;
  /** Where tokens from one home GPU cross to another column. One lane per home, so they do not collide. */
  lane: (home: number) => number;
  boxTop: number;
  boxBottom: number;
  /** Bottom edge of the first place in a line, and the height of one place. */
  base: number;
  slot: number;
  size: number;
  expertY: number;
  expertW: number;
  expertGap: number;
}

const WIDE: Layout = {
  width: 720, height: 530, narrow: false, col: (g) => 93 + g * 178, boxW: 164, tray: (s) => [(s - 1.5) * 34, 66], lane: (h) => 96 + h * 18, boxTop: 168, boxBottom: 414, base: 368, slot: 24, size: 20, expertY: 391, expertW: 40, expertGap: 48,
};
const NARROW: Layout = {
  width: 380, height: 598, narrow: true, col: (g) => 49 + g * 94, boxW: 84, tray: (s) => [((s % 2) - 0.5) * 38, 96 - Math.floor(s / 2) * 32], lane: (h) => 126 + h * 18, boxTop: 198, boxBottom: 450, base: 404, slot: 25, size: 20, expertY: 427, expertW: 23, expertGap: 26,
};

const PHONE_WORDS = { route: 'The router stamps tokens', out: 'All-to-all: to the experts', work: 'Each GPU works its line', back: 'All-to-all: results go home' };
const WIDE_WORDS = { route: 'The router stamps each token with an expert', out: 'All-to-all: each token goes to its expert', work: 'Each GPU works through its line', back: 'All-to-all: each result goes home' };

const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** 0 before `from`, 1 after `to`, smooth between. */
const ramp = (x: number, from: number, to: number) => {
  const p = clamp((x - from) / (to - from));
  return p * p * (3 - 2 * p);
};
/** Hides words while tokens fly over them. */
const quiet = (t: number, from: number, to: number) => 1 - ramp(t, from, from + 1) + ramp(t, to - 1, to);
const f = (x: number) => Math.round(x * 10) / 10;

/** One shape per home GPU, centered on (0, 0). */
function shapePath(home: number, s: number): string {
  const r = s / 2;
  if (home === 0) return `M${-r} 0a${r} ${r} 0 1 0 ${s} 0a${r} ${r} 0 1 0 ${-s} 0Z`;
  if (home === 1) return `M${-r + 4} ${-r}h${s - 8}q4 0 4 4v${s - 8}q0 4 -4 4h${-(s - 8)}q-4 0 -4 -4v${-(s - 8)}q0 -4 4 -4Z`;
  if (home === 2) return `M0 ${-r - 2}L${r + 3} ${r - 1}H${-r - 3}Z`;
  return `M0 ${-r - 1}L${r + 3} 0L0 ${r + 1}L${-r - 3} 0Z`;
}

function Shape({ home, s, fill, stroke, width = 1.6, dashed }: { home: number; s: number; fill: string; stroke: string; width?: number; dashed?: boolean }) {
  return <path d={shapePath(home, s)} fill={fill} stroke={stroke} strokeWidth={width} strokeLinejoin="round" strokeDasharray={dashed ? '3 3' : undefined} />;
}

const soft = (tone: string) => `color-mix(in srgb, var(--${tone}) 24%, var(--bg))`;

const trayAt = (g: Layout, home: number, slot: number): XY => {
  const [dx, y] = g.tray(slot);
  return [g.col(home) + dx, y];
};
const lineAt = (g: Layout, gpu: number, place: number): XY => [g.col(gpu), g.base - (place + 0.5) * g.slot];

/** Down to the lane, across, then straight down into the line. No token passes through a GPU that is not its own. */
function route(g: Layout, k: Token, p: number): XY {
  const [x0, y0] = trayAt(g, k.home, k.slot);
  const [x1, y1] = lineAt(g, k.gpu, k.place);
  const lane = g.lane(k.home);
  return [x0 + (x1 - x0) * ramp(p, 0.2, 0.6), y0 + (lane - y0) * ramp(p, 0, 0.4) + (y1 - lane) * ramp(p, 0.52, 1)];
}

/** How far a token is along its route. 0: at home, 1: in the line. */
function along(k: Token, t: number): number {
  return t < k.backAt ? clamp((t - k.leaveAt) / (k.arriveAt - k.leaveAt)) : 1 - clamp((t - k.backAt) / (k.homeAt - k.backAt));
}

function TokenMark({ g, k, t, hot }: { g: Layout; k: Token; t: number; hot: boolean }) {
  const p = along(k, t);
  const [x, y] = route(g, k, p);
  const done = t >= k.doneAt;
  const working = t >= k.workAt && !done;
  // Stamps appear one place after another while the router reads the tokens.
  const stamped = t >= k.leaveAt - ROUTE_MS + 1;
  const isHot = hot && stamped && k.expert === HOT;
  const tone = done ? 'ok' : working ? 'accent' : isHot ? 'warn' : null;
  return (
    <g>
      {p > 0 &&
        p < 1 &&
        [0.05, 0.09, 0.13].map((lag, i) => {
          const behind = done ? p + lag : p - lag;
          if (behind <= 0 || behind >= 1) return null;
          const [tx, ty] = route(g, k, behind);
          return <circle key={lag} cx={f(tx)} cy={f(ty)} r={4.5 - i} fill={`var(--${done ? 'ok' : isHot ? 'warn' : 'muted'})`} opacity={0.4 - i * 0.11} />;
        })}
      <g transform={`translate(${f(x)} ${f(y)})`}>
        <Shape home={k.home} s={g.size} fill={tone ? soft(tone) : 'var(--bg)'} stroke={tone ? `var(--${tone})` : 'var(--fg)'} width={working ? 2.8 : 1.6} />
        {done ? (
          <path d="M-5 0l3.5 4l6.5 -8" fill="none" stroke="var(--ok)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          stamped && (
            <HandText x={0} y={k.home === 2 ? 3 : 1} size={14}>
              {EXPERTS[k.expert]}
            </HandText>
          )
        )}
      </g>
    </g>
  );
}

/** Parts that change only with the layout: names, boxes and the places where results come home. */
const Frame = memo(function Frame({ narrow }: { narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const top = g.lane(0) - 13;
  return (
    <g>
      <rect x={g.col(0) - g.boxW / 2} y={top} width={g.col(GPUS - 1) - g.col(0) + g.boxW} height={g.lane(GPUS - 1) + 13 - top} rx={10} fill="var(--surface)" />
      {Array.from({ length: GPUS }, (_, i) => (
        <g key={i}>
          <HandText x={g.col(i)} y={g.boxBottom + 16} size={14}>
            {gpuName(i)}
          </HandText>
          <g transform={`translate(${g.col(i) - (narrow ? 30 : 34)} 36)`}>
            <Shape home={i} s={12} fill="var(--fg)" stroke="var(--fg)" />
          </g>
          <HandText x={g.col(i) + (narrow ? 7 : 6)} y={36} size={16}>
            {gpuName(i)}
          </HandText>
          {Array.from({ length: PER_GPU }, (_, s) => {
            const [x, y] = trayAt(g, i, s);
            return (
              <g key={s} transform={`translate(${x} ${y})`}>
                <Shape home={i} s={g.size} fill="none" stroke="color-mix(in srgb, var(--muted) 45%, var(--bg))" dashed />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
});

const GpuBox = memo(function GpuBox({ narrow, i, slow }: { narrow: boolean; i: number; slow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  return (
    <SketchBox cx={g.col(i)} cy={(g.boxTop + g.boxBottom) / 2} w={g.boxW} h={g.boxBottom - g.boxTop} r={8} seed={seedOf(`expert-gpu-${i}`)} stroke={slow ? 'var(--warn)' : 'var(--muted)'} strokeWidth={slow ? 2.2 : 1.4} />
  );
});

const placeX = (g: Layout, gpu: number, place: number) => g.col(gpu) + (place - (PLACES - 1) / 2) * g.expertGap;

function ExpertCard({ g, x, y, expert, tone, copy, ghost, opacity = 1 }: { g: Layout; x: number; y: number; expert: number; tone?: string; copy?: boolean; ghost?: boolean; opacity?: number }) {
  return (
    <g transform={`translate(${f(x)} ${f(y)})`} opacity={opacity}>
      <rect x={-g.expertW / 2} y={-16} width={g.expertW} height={32} rx={6} fill={tone ? soft(tone) : 'var(--surface)'} stroke={tone ? `var(--${tone})` : ghost ? 'var(--muted)' : 'var(--fg)'} strokeWidth={tone ? 2.2 : 1.4} strokeDasharray={copy || ghost ? '4 3' : undefined} />
      <HandText x={0} y={1} size={16} color={ghost ? 'var(--muted)' : undefined}>
        {EXPERTS[expert]}
      </HandText>
    </g>
  );
}

function Experts({ g, w }: { g: Layout; w: World }) {
  const { config, want, step, glides, t } = w;
  const p = glides.length ? ramp(t, step.start, step.start + MOVE_MS) : 1;
  const copy = copyOn(config);
  return (
    <g>
      {config.places.map((row, gpu) =>
        row.map((e, i) => {
          const x = placeX(g, gpu, i);
          const next = want.places[gpu][i];
          const arriving = p < 1 && glides.some((m) => m.to?.[0] === gpu && m.to[1] === i);
          const busy = step.tokens.some((k) => k.gpu === gpu && k.expert === e && t >= k.workAt && t < k.doneAt);
          return (
            <g key={`${gpu}-${i}`}>
              {(e === null || arriving) && <rect x={x - g.expertW / 2} y={g.expertY - 16} width={g.expertW} height={32} rx={6} fill="none" stroke="var(--border)" strokeDasharray="3 4" />}
              {e !== null && !arriving && <ExpertCard g={g} x={x} y={g.expertY} expert={e} copy={e === HOT && gpu === copy} tone={busy ? 'accent' : config.hot && e === HOT ? 'warn' : undefined} />}
              {e === null && next !== null && <ExpertCard g={g} x={x} y={g.expertY} expert={next} ghost />}
              {e !== null && next !== e && <path d={`M${x - 10} ${g.expertY - 12}l20 24m0 -24l-20 24`} stroke="var(--bad)" strokeWidth={2} />}
            </g>
          );
        }),
      )}
      {p < 1 &&
        glides.map((m) => {
          const from = [placeX(g, ...m.from), g.expertY] as const;
          if (!m.to) return <ExpertCard key={m.expert} g={g} x={from[0]} y={from[1]} expert={m.expert} copy opacity={1 - p} />;
          const x = from[0] + (placeX(g, ...m.to) - from[0]) * p;
          return <ExpertCard key={m.expert} g={g} x={x} y={g.expertY - (1 - (2 * p - 1) ** 4) * 48} expert={m.expert} tone="accent" />;
        })}
    </g>
  );
}

/** Words under a GPU box, only where something differs from the start. */
function Tags({ g, w }: { g: Layout; w: World }) {
  const { config, want } = w;
  const copy = copyOn(config);
  return (
    <g>
      {config.places.map((row, gpu) => {
        const hot = config.hot && row.includes(HOT);
        const changes = row.some((e, i) => e !== want.places[gpu][i]);
        const text = changes ? 'changes next' : gpu === copy ? `copy of ${EXPERTS[HOT]}` : hot ? `${EXPERTS[HOT]} is hot` : '';
        return text ? (
          <HandText key={gpu} x={g.col(gpu)} y={g.boxBottom + 34} size={14} color={hot && !changes ? 'var(--warn)' : 'var(--muted)'}>
            {text}
          </HandText>
        ) : null;
      })}
    </g>
  );
}

/** The part of the step each GPU spends with nothing to do. */
function Waits({ g, w }: { g: Layout; w: World }) {
  const { step, t } = w;
  const clock = Math.min(t, step.workDone);
  return (
    <g>
      {step.lines.map((n, gpu) => {
        const free = step.arrive + n * WORK_MS;
        const ms = clock - free;
        if (ms <= 0) return null;
        const h = (ms / WORK_MS) * g.slot;
        const bottom = g.base - n * g.slot;
        const width = g.narrow ? 70 : 104;
        return (
          <g key={gpu}>
            <rect x={g.col(gpu) - width / 2} y={f(bottom - h + 1)} width={width} height={f(Math.max(0, h - 2))} rx={6} fill="color-mix(in srgb, var(--muted) 14%, var(--bg))" stroke="var(--muted)" strokeDasharray="5 4" />
            {h >= 36 && (
              <g opacity={f(quiet(t, step.workDone, step.end))}>
                <HandText x={g.col(gpu)} y={bottom - h / 2} size={14}>
                  {`waits\n${Math.floor(ms)} ms`}
                </HandText>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** One upright bar per step: out, longest line, back. The newest is on the right. */
function Times({ g, w }: { g: Layout; w: World }) {
  const { step, history, t } = w;
  const live = t < step.end;
  const running = { index: step.index, ms: Math.max(0, Math.min(t, step.end) - step.leave), longest: Math.max(...step.lines) };
  const shown = g.narrow ? KEPT - 1 : KEPT;
  const bars = [...history, ...(live ? [running] : [])].slice(-shown);
  const base = g.height - 24;
  const gap = 70;
  const left = g.narrow ? 46 : 180;
  const px = 0.82;
  const even = stepMsFor(Array<number>(GPUS).fill(PER_GPU));
  const right = left + gap * (shown - 1) + 24;
  return (
    <g>
      {/* A phone has no room beside the bars, so both labels sit above them. */}
      <HandText x={g.narrow ? 12 : 20} y={g.narrow ? base - 66 : base - 24} size={14} anchor="start" color="var(--muted)">
        {'time per step'}
      </HandText>
      <line x1={left - 24} x2={right} y1={base} y2={base} stroke="var(--border)" />
      <HandText x={g.narrow ? g.width - 12 : right + 12} y={g.narrow ? base - 66 : base - even * px} size={14} anchor={g.narrow ? 'end' : 'start'} color="var(--muted)">
        {`${g.narrow ? '- - ' : ''}even load: ${even} ms`}
      </HandText>
      {bars.map((b, i) => {
        const x = left + i * gap;
        const now = live && b.index === step.index;
        const travel = Math.min(b.ms, TRAVEL_MS);
        const back = now ? Math.max(0, t - step.workDone) : TRAVEL_MS;
        const work = Math.max(0, b.ms - travel - back);
        const slow = b.longest > PER_GPU + 1;
        return (
          <g key={b.index}>
            <rect x={x - 11} y={f(base - travel * px)} width={22} height={f(travel * px)} fill="var(--muted)" opacity={0.45} />
            <rect x={x - 11} y={f(base - (travel + work) * px)} width={22} height={f(work * px)} fill={slow ? 'var(--warn)' : 'var(--accent)'} />
            <rect x={x - 11} y={f(base - b.ms * px)} width={22} height={f(Math.max(0, b.ms - travel - work) * px)} fill="var(--muted)" opacity={0.45} />
            <HandText x={x} y={base + 13} size={14} color={now ? 'var(--muted)' : slow ? 'var(--warn)' : undefined}>
              {now ? 'now' : `${b.ms} ms`}
            </HandText>
          </g>
        );
      })}
      <line x1={left - 24} x2={right} y1={f(base - even * px)} y2={f(base - even * px)} stroke="var(--fg)" strokeDasharray="4 4" opacity={0.6} />
    </g>
  );
}

function moveWords({ glides: [m] }: World): string {
  if (!m.to) return `The copy of expert ${EXPERTS[m.expert]} is removed`;
  return `Expert ${EXPERTS[m.expert]} ${m.expert === HOT ? 'is copied' : 'moves'} to ${gpuName(m.to[0])}`;
}

/** Who waits for whom right now, or null while most GPUs still work. */
function waitWords({ step, t }: World): string | null {
  const busy = step.lines.flatMap((n, g) => (t < step.arrive + n * WORK_MS ? [gpuName(g)] : []));
  if (busy.length > GPUS / 2) return null;
  return `${GPUS - busy.length} GPUs wait for ${busy.join(' and ')}`;
}

/** Draws one moment of the cluster. It holds no state of its own. */
export default function ExpertView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const { step, t } = w;
  const longest = Math.max(...step.lines);
  const slow = (n: number) => n === longest && n > PER_GPU + 1 && t >= step.arrive;
  const words = narrow ? PHONE_WORDS : WIDE_WORDS;
  const phase =
    t < step.routeAt ? moveWords(w) : t < step.leave ? words.route : t < step.arrive ? words.out : t < step.workDone ? (waitWords(w) ?? words.work) : t < step.end ? words.back : `Step done in ${step.end - step.leave} ms`;
  // The clock rises through the lines: everything below it is past.
  const clock = g.base - ((Math.min(t, step.workDone) - step.arrive) / WORK_MS) * g.slot;
  const appear = step.index === 1 ? 1 : ramp(t, step.routeAt, step.routeAt + 1.5);
  const leaving = 1 - ramp(t, step.end + HOLD_MS / 2, step.end + HOLD_MS);
  const network = quiet(t, step.leave, step.arrive) - 1 + quiet(t, step.workDone, step.end);
  return (
    <SketchSvg width={g.width} height={g.height} label="Four GPUs. Each starts with four tokens. Tokens fly to the GPU that holds their expert, stand in line, and fly back.">
      <HandText x={g.width / 2} y={11} size={14} color="var(--accent)">
        {phase}
      </HandText>
      <Frame narrow={narrow} />
      {step.lines.map((n, i) => (
        <GpuBox key={i} narrow={narrow} i={i} slow={slow(n)} />
      ))}
      <g opacity={f(network)}>
        <HandText x={g.width / 2} y={(g.lane(0) + g.lane(GPUS - 1)) / 2} size={14} color="var(--muted)">
          {'network between the GPUs'}
        </HandText>
      </g>
      <g opacity={f(leaving)}>
        <Waits g={g} w={w} />
      </g>
      {t > step.arrive && t < step.workDone && (
        <line x1={g.col(0) - g.boxW / 2} x2={g.col(GPUS - 1) + g.boxW / 2} y1={f(clock)} y2={f(clock)} stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="7 5" />
      )}
      <Experts g={g} w={w} />
      <Tags g={g} w={w} />
      <g opacity={f(appear * leaving)}>
        {step.tokens.map((k) => (
          <TokenMark key={k.id} g={g} k={k} t={t} hot={step.hot} />
        ))}
      </g>
      <Times g={g} w={w} />
    </SketchSvg>
  );
}
