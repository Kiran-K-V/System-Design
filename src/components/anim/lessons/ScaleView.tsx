import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { busySlots, CHECK_MS, cpuAverage, CPU_TARGET, MAX_PODS, podCpu, QUEUE_CAP, QUEUE_TARGET, readyPods, SAMPLE_MS, SAMPLES, SLOTS, startingPods, type Job, type Pod, type World } from './scaleSim.ts';

type XY = readonly [number, number];

interface Layout {
  width: number;
  height: number;
  /** Queue: x of the head place, places per row and distance between places. */
  head: number;
  cols: number;
  place: number;
  /** Columns given up for the text at the tail of a queue that does not fit. */
  overCols: number;
  /** Baseline of the "slots taken" label under the pods. */
  slotsY: number;
  /** Pods per row, their size, the first left edge and top, and the gap. */
  perRow: number;
  podW: number;
  podH: number;
  podX: number;
  podY: number;
  gap: number;
  scaler: { x: number; y: number; w: number; h: number };
  chart: { x: number; y: number; w: number };
}
const WIDE: Layout = {
  width: 720,
  height: 440,
  head: 694,
  cols: 32,
  place: 18,
  overCols: 8,
  slotsY: 242,
  perRow: 8,
  podW: 80,
  podH: 118,
  podX: 12,
  podY: 108,
  gap: 8,
  scaler: { x: 12, y: 254, w: 256, h: 172 },
  chart: { x: 296, y: 254, w: 412 },
};
const NARROW: Layout = {
  width: 380,
  height: 712,
  head: 360,
  cols: 20,
  place: 15,
  overCols: 9,
  slotsY: 367,
  perRow: 4,
  podW: 82,
  podH: 118,
  podX: 14,
  podY: 108,
  gap: 8,
  scaler: { x: 14, y: 386, w: 352, h: 116 },
  chart: { x: 14, y: 530, w: 352 },
};

/** Lane between the queue and the pods, where jobs travel sideways. */
const LANE_Y = 94;
const QUEUE_Y = 50;
const ROW_H = 16;
const R = 6;
/** Time a job takes from the queue to its slot, and an order from the autoscaler to its pod. */
const FLY_MS = 900;
const ORDER_MS = 4000;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const n1 = (n: number) => n.toFixed(1);

/** Point at share `p` of the length of a path. */
function along(path: XY[], p: number): XY {
  const lengths = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i][0], b[1] - path[i][1]));
  let left = clamp(p) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i]) {
      const k = lengths[i] ? left / lengths[i] : 0;
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
    }
    left -= lengths[i];
  }
  return path[path.length - 1];
}

/** Place 0 is next in line. Places fill two rows, right to left. */
const placeAt = (g: Layout, i: number): XY => {
  const k = Math.min(i, g.cols * 2 - 1);
  return [g.head - Math.floor(k / 2) * g.place, QUEUE_Y + (k % 2) * ROW_H];
};
const podAt = (g: Layout, pos: number): XY => [g.podX + (pos % g.perRow) * (g.podW + g.gap), g.podY + Math.floor(pos / g.perRow) * (g.podH + g.gap)];
const slotAt = (g: Layout, pos: number, slot: number): XY => {
  const [x, y] = podAt(g, pos);
  return [x + g.podW / 2 + (slot % 2 ? 15 : -15), y + 20 + Math.floor(slot / 2) * 28];
};

function JobMark({ x, y, duty, waiting }: { x: number; y: number; duty?: number; waiting?: boolean }) {
  if (duty !== undefined && duty < 0.5) return <circle cx={n1(x)} cy={n1(y)} r={R} fill="var(--bg)" stroke="var(--warn)" strokeWidth={2.5} />;
  return <circle cx={n1(x)} cy={n1(y)} r={R} fill={waiting ? 'var(--warn)' : 'var(--accent)'} />;
}

/** `rank`: place among the jobs that left the queue at the same moment, so they do not fly as one dot. */
function SlotJob({ g, pod, j, t, rank }: { g: Layout; pod: Pod; j: Job; t: number; rank: number }) {
  const [x, y] = slotAt(g, pod.pos, j.slot);
  const p = (t - j.from) / FLY_MS;
  if (p >= 1) return <JobMark x={x} y={y} duty={j.duty} />;
  // Down the gap left of the pod column, so the dot does not cross another pod.
  const [left, top] = podAt(g, pod.pos);
  const lane = left - g.gap / 2;
  const [fx, fy] = along(
    [
      placeAt(g, rank),
      [placeAt(g, rank)[0], LANE_Y],
      ...(top === g.podY ? ([[x, LANE_Y]] as XY[]) : ([[lane, LANE_Y], [lane, top - g.gap / 2], [x, top - g.gap / 2]] as XY[])),
      [x, y],
    ],
    p,
  );
  return <JobMark x={fx} y={fy} duty={j.duty} />;
}

function PodView({ g, pod, t }: { g: Layout; pod: Pod; t: number }) {
  const [x, y] = podAt(g, pod.pos);
  const mid = x + g.podW / 2;
  const starting = pod.state === 'starting';
  const leaving = pod.state === 'leaving';
  // The bar counts only jobs that have reached their slot, so it never runs ahead of the dots.
  const cpu = podCpu({ ...pod, jobs: pod.jobs.filter((j) => t - j.from >= FLY_MS) });
  const bar = g.podW - 16;
  const color = starting ? 'var(--warn)' : leaving ? 'var(--muted)' : 'var(--fg)';
  return (
    <g>
      <SketchBox cx={mid} cy={y + g.podH / 2} w={g.podW} h={g.podH} r={10} seed={seedOf(`scale-pod-${pod.pos}`)} stroke={color} dashed={starting || leaving} fill={starting ? 'var(--warn)' : undefined} />
      {starting ? (
        <>
          <HandText x={mid} y={y + 36} size={14}>
            starting
          </HandText>
          <rect x={x + 8} y={y + 58} width={bar} height={8} rx={3} fill="var(--bg)" stroke="var(--warn)" />
          <rect x={x + 8} y={y + 58} width={n1(bar * clamp((t - pod.from) / (pod.readyAt - pod.from)))} height={8} rx={3} fill="var(--warn)" />
        </>
      ) : (
        <>
          {[0, 1, 2, 3].map((s) => {
            const [sx, sy] = slotAt(g, pod.pos, s);
            const j = pod.jobs.find((k) => k.slot === s);
            const done = j ? clamp((t - j.from) / (j.at - j.from)) : 0;
            return (
              <g key={s}>
                <rect x={sx - 12} y={sy - 12} width={24} height={24} rx={5} fill="var(--bg)" stroke={j ? 'var(--muted)' : 'var(--border)'} strokeWidth={1.5} />
                {j && <rect x={sx - 11} y={n1(sy + 11 - 22 * done)} width={22} height={n1(22 * done)} rx={3} fill={j.duty < 0.5 ? 'var(--muted)' : 'var(--accent)'} opacity={0.3} />}
              </g>
            );
          })}
          <rect x={x + 8} y={y + 68} width={bar} height={8} rx={3} fill="var(--bg)" stroke="var(--border)" />
          <rect x={x + 8} y={y + 68} width={n1((bar * cpu) / 100)} height={8} rx={3} fill="var(--accent)" />
          <line x1={x + 8 + (bar * CPU_TARGET) / 100} x2={x + 8 + (bar * CPU_TARGET) / 100} y1={y + 65} y2={y + 79} stroke="var(--fg)" strokeWidth={1.5} />
          <HandText x={mid} y={y + 90} size={14} color="var(--muted)">
            {`cpu ${cpu}%`}
          </HandText>
        </>
      )}
      <HandText x={mid} y={y + 107} size={14} color={leaving ? 'var(--muted)' : 'var(--fg)'}>
        {leaving ? `leaving` : `pod ${pod.no}`}
      </HandText>
    </g>
  );
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function verdict(w: World): [string, string] {
  const c = w.check;
  if (!c || c.signal !== w.signal) return ['reads it at the next check', 'var(--muted)'];
  if (c.outcome === 'add') return [`orders ${c.now - c.had} more pod${c.now - c.had === 1 ? '' : 's'}`, 'var(--warn)'];
  // Jobs wait and the CPU reading is low: that matters more than any countdown to a removal.
  const blind = c.signal === 'cpu' && c.reading < CPU_TARGET && w.queue.length > 0 && !startingPods(w).length;
  if (blind && (c.outcome === 'keep' || c.outcome === 'hold')) return ['under target, adds nothing', 'var(--warn)'];
  if (c.outcome === 'wait') return ['waits for a pod to leave', 'var(--warn)'];
  if (c.outcome === 'remove') return [`removes ${c.had - c.now} pod${c.had - c.now === 1 ? '' : 's'}`, 'var(--fg)'];
  if (c.outcome === 'hold') return [`keeps ${c.now} for ${mmss(c.holdUntil - w.t)} more`, 'var(--warn)'];
  const starting = startingPods(w).length;
  if (starting) return [`waits for ${starting} starting pod${starting === 1 ? '' : 's'}`, 'var(--warn)'];
  if (c.outcome === 'max') return [`stuck at the maximum, ${MAX_PODS}`, w.queue.length ? 'var(--bad)' : 'var(--fg)'];
  // The last check waited for pods that are ready now.
  if (c.outcome === 'keep' && c.signal === 'cpu' && c.reading > CPU_TARGET * 1.1) return ['new pods ready', 'var(--ok)'];
  return ['no change', 'var(--fg)'];
}

function Scaler({ g, w }: { g: Layout; w: World }) {
  const { x, y, w: wide, h } = g.scaler;
  const narrow = g === NARROW;
  const c = w.check && w.check.signal === w.signal ? w.check : null;
  const cpu = w.signal === 'cpu';
  const next = clamp(1 - (w.nextCheck - w.t) / CHECK_MS);
  const [word, color] = verdict(w);
  const flash = c && w.t - c.t < 2500;
  const left = x + 14;
  const value = c ? (cpu ? `${c.reading}%` : `${c.reading}`) : '?';
  const target = cpu ? `target ${CPU_TARGET}%` : `target ${QUEUE_TARGET} per pod`;
  return (
    <g>
      <SketchBox cx={x + wide / 2} cy={y + h / 2} w={wide} h={h} r={10} seed={seedOf('scale-hpa')} stroke="var(--accent)" strokeWidth={2} />
      {flash && <rect x={x + 5} y={y + 5} width={wide - 10} height={h - 10} rx={8} fill="var(--accent)" opacity={0.12} />}
      <HandText x={left} y={y + 20} size={18} anchor="start">
        Autoscaler
      </HandText>
      <HandText x={left} y={y + (narrow ? 46 : 48)} size={14} anchor="start" color="var(--muted)">
        {cpu ? 'reads: average CPU' : 'reads: waiting jobs'}
      </HandText>
      <HandText x={left} y={y + (narrow ? 74 : 80)} size={28} anchor="start" color="var(--accent)">
        {value}
      </HandText>
      <HandText x={narrow ? x + wide - 14 : left} y={narrow ? y + 46 : y + 112} size={14} anchor={narrow ? 'end' : 'start'} color="var(--muted)">
        {target}
      </HandText>
      <HandText x={narrow ? x + wide - 14 : left} y={narrow ? y + 74 : y + 137} size={16} anchor={narrow ? 'end' : 'start'} color={color}>
        {word}
      </HandText>
      <HandText x={left} y={y + h - (narrow ? 16 : 14)} size={14} anchor="start" color="var(--muted)">
        next check
      </HandText>
      <rect x={x + 104} y={y + h - (narrow ? 20 : 18)} width={wide - 118} height={8} rx={4} fill="var(--bg)" stroke="var(--border)" />
      <rect x={x + 104} y={y + h - (narrow ? 20 : 18)} width={n1((wide - 118) * next)} height={8} rx={4} fill="var(--accent)" />
    </g>
  );
}

function Chart({ g, w }: { g: Layout; w: World }) {
  const { x, y, w: wide } = g.chart;
  const span = (SAMPLES - 1) * SAMPLE_MS;
  const right = x + wide;
  const plotLeft = x + 30;
  const at = (t: number) => right - ((w.t - t) / span) * (right - plotLeft);
  const seen = w.history.filter((h) => w.t - h.t <= span);
  const now = { t: w.t, queue: w.queue.length, ready: readyPods(w).length, total: w.pods.filter((p) => p.state !== 'leaving').length };
  const points = [...seen, now];
  const top = Math.max(10, Math.ceil(Math.max(...points.map((p) => p.queue)) / 10) * 10);
  const qBase = y + 78;
  const pBase = y + 160;
  const qy = (n: number) => qBase - (n / top) * 38;
  const py = (n: number) => pBase - (n / MAX_PODS) * 46;
  const line = (f: (p: (typeof points)[number]) => number) => points.map((p, i) => `${i ? 'L' : 'M'}${n1(at(p.t))} ${n1(f(p))}`).join(' ');
  /** Steps: a count holds until the next sample. */
  const steps = (f: (p: (typeof points)[number]) => number) => points.map((p, i) => (i ? `H${n1(at(p.t))} V${n1(f(p))}` : `M${n1(at(p.t))} ${n1(f(p))}`)).join(' ');
  const marks = w.marks.filter((m) => w.t - m.t <= span);
  return (
    <g>
      <HandText x={x} y={y + 18} size={14} anchor="start" color="var(--warn)">
        queue length
      </HandText>
      <HandText x={x} y={y + 94} size={14} anchor="start" color="var(--ok)">
        ready pods
      </HandText>
      <HandText x={right} y={y + 94} size={14} anchor="end" color="var(--muted)">
        {'- - with pods still starting'}
      </HandText>
      <HandText x={plotLeft - 6} y={qy(top) + 2} size={14} anchor="end" color="var(--muted)">
        {String(top)}
      </HandText>
      <HandText x={plotLeft - 6} y={py(MAX_PODS) + 2} size={14} anchor="end" color="var(--muted)">
        {String(MAX_PODS)}
      </HandText>
      {[qBase, pBase].map((base) => (
        <g key={base}>
          <line x1={plotLeft} x2={right} y1={base} y2={base} stroke="var(--muted)" />
          <HandText x={plotLeft - 6} y={base - 4} size={14} anchor="end" color="var(--muted)">
            0
          </HandText>
        </g>
      ))}
      <line x1={plotLeft} x2={right} y1={py(MAX_PODS)} y2={py(MAX_PODS)} stroke="var(--border)" strokeDasharray="2 4" />
      <path d={`${line((p) => qy(p.queue))} L${n1(right)} ${qBase} L${n1(at(points[0].t))} ${qBase} Z`} fill="var(--warn)" opacity={0.18} />
      <path d={line((p) => qy(p.queue))} fill="none" stroke="var(--warn)" strokeWidth={2} />
      <path d={steps((p) => py(p.total))} fill="none" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" />
      <path d={steps((p) => py(p.ready))} fill="none" stroke="var(--ok)" strokeWidth={2.5} />
      {marks.map((m, i) => {
        const mx = at(m.t);
        // A label that would run into the next one is left out. Its line stays.
        const next = marks[i + 1] ? at(marks[i + 1].t) : Infinity;
        const room = next - mx > 100;
        const flip = mx > right - 100;
        return (
          <g key={`${m.t}-${m.label}`}>
            {/* Two pieces, so the line does not cross the labels between the strips. */}
            <line x1={mx} x2={mx} y1={y + 30} y2={qBase} stroke="var(--fg)" strokeDasharray="3 3" />
            <line x1={mx} x2={mx} y1={y + 108} y2={pBase} stroke="var(--fg)" strokeDasharray="3 3" />
            {room && (
              <HandText x={flip ? Math.min(mx, right) : mx} y={pBase + 13} size={14} anchor={flip ? 'end' : mx < plotLeft + 40 ? 'start' : 'middle'}>
                {m.label}
              </HandText>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Draws one moment. It holds no state of its own. */
export default function ScaleView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const places = g.cols * 2;
  const over = w.queue.length > places;
  const shown = over ? places - g.overCols * 2 : places;
  const full = w.queue.length >= QUEUE_CAP && w.turnedAway > 0;
  /** Right end of the text at the tail of a queue that does not fit. */
  const textX = g.head - (shown / 2) * g.place + 4;
  const empty = Array.from({ length: MAX_PODS }, (_, pos) => pos).filter((pos) => !w.pods.some((p) => p.pos === pos));
  const overText = full ? `full, ${w.turnedAway} turned away` : `+${w.queue.length - shown} more`;
  // Arrivals stop before the text. 6.4 is about the width of one letter at this size.
  const tail: XY = over ? [textX - overText.length * 6.4 - 8, QUEUE_Y + ROW_H / 2] : placeAt(g, w.queue.length);
  const ordered = w.pods.filter((p) => p.state === 'starting' && w.t - p.from < ORDER_MS);
  const jobs = w.pods.flatMap((pod) => pod.jobs.map((j) => ({ pod, j }))).sort((a, b) => a.j.id - b.j.id);
  return (
    <SketchSvg width={g.width} height={g.height} label={`A queue of jobs, ${readyPods(w).length} ready pods with a CPU average of ${cpuAverage(w)} percent, an autoscaler and a chart of queue length and pods`}>
      <HandText x={12} y={18} size={18} anchor="start">
        {`Queue: ${w.queue.length} waiting`}
      </HandText>
      <HandText x={g.width - 12} y={18} size={14} anchor="end" color={w.spike || w.slow ? 'var(--warn)' : 'var(--muted)'}>
        {`${w.spike ? 'spike' : 'normal'} load, ${w.slow ? 'slow' : 'fast'} partner`}
      </HandText>
      {Array.from({ length: shown }, (_, i) => {
        const [x, y] = placeAt(g, i);
        return <circle key={i} cx={x} cy={y} r={2} fill="var(--border)" />;
      })}
      {w.queue.slice(0, shown).map((id, i) => {
        const [x, y] = placeAt(g, i);
        return <JobMark key={id} x={x} y={y} waiting />;
      })}
      {over && (
        <HandText x={textX} y={QUEUE_Y + ROW_H / 2 + 5} size={14} anchor="end" color={full ? 'var(--bad)' : 'var(--warn)'}>
          {overText}
        </HandText>
      )}
      {w.incoming.map((j) => {
        const [x, y] = along([[6, QUEUE_Y + ROW_H / 2], tail], (w.t - j.from) / (j.at - j.from));
        // The way is short when the queue does not fit: two lanes keep the dots apart.
        return <circle key={j.id} cx={n1(x)} cy={n1(over ? y + (j.id % 2 ? 6 : -6) : y)} r={R - 1} fill="var(--warn)" />;
      })}

      {empty.map((pos) => {
        const [x, y] = podAt(g, pos);
        return <rect key={pos} x={x + 2} y={y + 2} width={g.podW - 4} height={g.podH - 4} rx={10} fill="none" stroke="var(--border)" strokeDasharray="3 6" />;
      })}
      {w.pods.map((p) => (
        <PodView key={p.no} g={g} pod={p} t={w.t} />
      ))}
      {jobs.map(({ pod, j }) => (
        <SlotJob key={j.id} g={g} pod={pod} j={j} t={w.t} rank={jobs.filter((o) => o.j.from === j.from && o.j.id < j.id).length} />
      ))}

      <Scaler g={g} w={w} />
      {ordered.map((p) => {
        const k = (w.t - p.from) / ORDER_MS;
        const [x, y] = podAt(g, p.pos);
        // Orders of one check leave side by side.
        const batch = ordered.filter((o) => o.from === p.from);
        const from: XY = [g.scaler.x + g.scaler.w / 2 + (batch.indexOf(p) - (batch.length - 1) / 2) * 18, g.scaler.y];
        const end: XY = [x + g.podW / 2, y + g.podH];
        const [ox, oy] = along([from, end], k);
        return <rect key={p.no} x={n1(ox - 5)} y={n1(oy - 5)} width={10} height={10} fill="var(--warn)" transform={`rotate(45 ${n1(ox)} ${n1(oy)})`} />;
      })}
      {/* A backing, so an order that passes goes behind the words. */}
      <rect x={g.width - 182} y={g.slotsY - 13} width={172} height={18} fill="var(--bg)" />
      <HandText x={g.width - 12} y={g.slotsY} size={14} anchor="end" color={readyPods(w).length * SLOTS === busySlots(w) ? 'var(--fg)' : 'var(--muted)'}>
        {`slots ${busySlots(w)} of ${readyPods(w).length * SLOTS} taken`}
      </HandText>
      <Chart g={g} w={w} />
    </SketchSvg>
  );
}
