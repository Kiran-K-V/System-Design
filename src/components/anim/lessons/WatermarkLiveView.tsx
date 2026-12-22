import { HandText, SketchSvg } from '../sketch';
import { isClosed, LATE_MS, SHOWN, SIZE_MS, SLIDE_MS, windowOf, type Chip, type Flight, type Source, type Win, type World } from './watermarkSim.ts';
import { mark } from './watermarkScenes.ts';

interface Layout {
  width: number;
  left: number;
  bucket: number;
  chip: number;
}
// The margin left of the windows is the lane that a dropped event falls down.
const WIDE: Layout = { width: 720, left: 58, bucket: 218, chip: 28 };
const NARROW: Layout = { width: 380, left: 34, bucket: 114, chip: 22 };

const HEIGHT = 540;
/** The job clock and the name of the axis, always in the same place. */
const HEADER_Y = 14;
const SOURCE_Y = 56;
const BUCKET_TOP = 138;
const AXIS_Y = 282;
const FLOOR = AXIS_Y - 20;
const ROW = 30;
const ROWS = 4;
const RESULT_Y = 370;
const LATE_LABEL_Y = 424;
const LATE_Y = 450;
const STRIP_Y = 490;
const FORMULA_Y = 526;

type Tone = 'accent' | 'ok' | 'warn' | 'bad' | 'muted' | 'fg';
const tv = (tone: Tone) => `var(--${tone})`;
const s = (ms: number) => `${Math.round(ms / 1000)} s`;
const ease = (p: number) => Math.max(0, Math.min(1, p));

function Stamp({ x, y, size, stamp, tone, dashed }: { x: number; y: number; size: number; stamp: number; tone: Tone; dashed?: boolean }) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={6} fill="var(--bg)" />
      <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={6} fill={tv(tone)} fillOpacity={0.15} stroke={tv(tone)} strokeWidth={1.6} strokeDasharray={dashed ? '4 3' : undefined} />
      <HandText x={0} y={1} size={14} mono>
        {String(stamp / 1000)}
      </HandText>
    </g>
  );
}

function scene(g: Layout, w: World) {
  const offset = w.firstFrom + (w.first - w.firstFrom) * ease((w.t - w.firstAt) / SLIDE_MS);
  const right = g.left + SHOWN * g.bucket;
  const x = (ms: number) => g.left + (ms / SIZE_MS - offset) * g.bucket;
  /** Where each chip of a window sits: at its time on the axis, one row up when that place is taken. */
  const places = (index: number, chips: { stamp: number; at: number }[]) => {
    const rows: number[][] = [];
    const lo = x(index * SIZE_MS) + g.chip / 2 + 4;
    const hi = x((index + 1) * SIZE_MS) - g.chip / 2 - 4;
    return chips.map((c) => {
      const cx = Math.max(lo, Math.min(hi, x(w.mode === 'clock' ? c.at : c.stamp)));
      let r = 0;
      while (rows[r]?.some((o) => Math.abs(o - cx) < g.chip + 1)) r++;
      (rows[r] ??= []).push(cx);
      return [cx, FLOOR - Math.min(r, ROWS - 1) * ROW, r] as const;
    });
  };
  return { x, right, places };
}

const sourceX = (g: Layout, w: World, i: number) => (w.sources.length === 1 ? g.width / 2 : g.width * (i === 0 ? 0.27 : 0.73));

function SourceBox({ g, w, src, i }: { g: Layout; w: World; src: Source; i: number }) {
  const cx = sourceX(g, w, i);
  const width = g === WIDE ? 150 : 118;
  const tone: Tone = src.idle ? 'muted' : src.held ? 'warn' : 'fg';
  const state = src.idle ? 'idle' : src.held ? 'stuck' : null;
  const queue = src.queue.slice(-5);
  return (
    <g>
      <rect x={cx - width / 2} y={SOURCE_Y - 24} width={width} height={48} rx={8} fill="var(--node)" stroke={tv(tone)} strokeWidth={1.6} strokeDasharray={src.idle ? '6 4' : undefined} />
      <HandText x={cx} y={SOURCE_Y - 9} size={16}>
        {state ? `${src.name.replace('Source ', '')}: ${state}` : src.name}
      </HandText>
      <HandText x={cx} y={SOURCE_Y + 12} size={14} color="var(--muted)">
        {src.maxStamp === null ? 'nothing sent' : `newest ${s(src.maxStamp)}`}
      </HandText>
      {queue.map((stamp, k) => (
        <Stamp key={stamp} x={cx + (k - (queue.length - 1) / 2) * (g.chip + 3)} y={SOURCE_Y + 26 + g.chip / 2 + 2} size={g.chip} stamp={stamp} tone="warn" dashed />
      ))}
      {src.queue.length > 5 && (
        <HandText x={cx + 3 * (g.chip + 3)} y={SOURCE_Y + 28 + g.chip / 2} size={14} color="var(--warn)">
          {`+${src.queue.length - 5}`}
        </HandText>
      )}
    </g>
  );
}

/** An event that exists but has not left: a phone without signal is holding it. */
function Offline({ g, f }: { g: Layout; f: Flight }) {
  const cx = g.width - (g === WIDE ? 90 : 52);
  return (
    <g>
      <rect x={cx - 44} y={SOURCE_Y - 24} width={88} height={78} rx={8} fill="none" stroke="var(--warn)" strokeWidth={1.6} strokeDasharray="6 4" />
      <HandText x={cx} y={SOURCE_Y - 8} size={14} color="var(--warn)">
        offline
      </HandText>
      <Stamp x={cx} y={SOURCE_Y + 26} size={g.chip} stamp={f.stamp} tone="warn" dashed />
    </g>
  );
}

/** Draws one moment of the job. It holds no state of its own. */
export default function WatermarkLiveView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  const { x, right, places } = scene(g, w);
  const clock = w.mode === 'clock';
  const first = Math.floor(w.firstFrom === w.first || w.t - w.firstAt >= SLIDE_MS ? w.first : w.firstFrom);
  const shown = Array.from({ length: SHOWN + (w.t - w.firstAt < SLIDE_MS ? w.first - first : 0) }, (_, k) => first + k);
  const wins = new Map<number, Win>(w.windows.map((win) => [win.index, win]));

  // The line: the job clock, or the watermark easing from its old place to its new one.
  const from = w.wmFrom < 0 ? 0 : w.wmFrom;
  const at = clock ? w.t : w.wm + 1 < 0 ? -1 : from + (w.wm - from) * ease((w.t - w.wmAt) / SLIDE_MS) + 1;
  // A stuck source can leave the watermark behind the oldest window on screen.
  const behind = !clock && at >= 0 && x(at) < g.left - 0.5;
  const waiting = w.first - windowOf(Math.max(0, at));
  const hasLine = at >= 0 && !behind;
  const lineX = Math.max(g.left, Math.min(right, x(Math.max(0, at))));
  const lineTone: Tone = clock ? 'muted' : 'accent';
  const lineLabel = clock ? 'now' : hasLine ? `watermark ${mark(w.wm)}` : 'no watermark yet';

  const offline = w.flights.filter((f) => w.sources.length === 1 && !f.sent && f.from > w.t && f.stamp <= w.t && f.from - f.stamp > 2000);
  const lateIds = new Set(w.late.map((c) => c.id));

  const inView = (px: number) => Math.max(g.left + 14, Math.min(right - 14, px));
  const flying = w.flights
    .filter((f) => f.sent || (f.from <= w.t && f.at > w.t))
    .map((f) => {
      const index = clock ? windowOf(f.at) : windowOf(f.stamp);
      let tx: number;
      let ty: number;
      if (!clock && isClosed(w, index)) {
        // Too late: it stops at the top of its closed window, or in the lane if that window has left.
        tx = index < w.first ? g.left / 2 : inView(x(f.stamp));
        ty = BUCKET_TOP;
      } else {
        const chips = wins.get(index)?.chips ?? [];
        [tx, ty] = places(index, [...chips, f])[chips.length];
        tx = inView(tx);
      }
      const p = ease((w.t - f.from) / (f.at - f.from));
      const sx = sourceX(g, w, f.src);
      return { f, x: sx + (tx - sx) * p, y: SOURCE_Y + 40 + (ty - SOURCE_Y - 40) * p };
    });

  /** A missed event moves along the top of the windows, down the left margin, and into the dropped row. */
  const lane = g.left / 2;
  const lateSpot = (c: Chip, k: number): readonly [number, number] => {
    const own = windowOf(c.stamp);
    const path: [number, number][] = [
      [own < w.first ? lane : inView(x(c.stamp)), BUCKET_TOP],
      [lane, BUCKET_TOP],
      [lane, LATE_Y],
      [g.left + g.chip / 2 + k * (g.chip + 16), LATE_Y],
    ];
    const lengths = path.slice(1).map(([px, py], n) => Math.hypot(px - path[n][0], py - path[n][1]));
    let left = ease((w.t - c.at) / LATE_MS) * lengths.reduce((a, b) => a + b, 0);
    let n = 0;
    while (n < lengths.length - 1 && left > lengths[n]) left -= lengths[n++];
    const p = lengths[n] ? left / lengths[n] : 1;
    return [path[n][0] + (path[n + 1][0] - path[n][0]) * p, path[n][1] + (path[n + 1][1] - path[n][1]) * p];
  };

  const results = (index: number) => {
    const win = wins.get(index);
    const n = win?.chips.length ?? 0;
    if (!isClosed(w, index)) return { closed: false, wrong: false, text: n ? `open: ${n}` : 'open', note: null, sent: null };
    // By arrival time a window can hold events from before it, and lose its own to a later one.
    const own = win?.chips.filter((c) => windowOf(c.stamp) === index).length ?? 0;
    const extra = clock ? n - own : 0;
    const gone = clock ? Math.max(0, (win?.truth ?? 0) - own) : (win?.missed ?? 0);
    const note = [extra ? `${extra} extra` : '', gone ? `${gone} ${clock ? 'missing' : 'missed'}` : ''].filter(Boolean).join(', ') || null;
    const sent = win?.closedAt != null ? `sent at ${Math.round(win.closedAt / 100) / 10} s` : null;
    return { closed: true, wrong: !!note, text: note ? `wrong: ${n}` : `count ${n}`, note, sent };
  };

  const formula = () => {
    if (clock) return 'the stamp is ignored';
    const [a, b] = w.sources;
    const own = (src: Source) => (src.maxStamp === null ? 'none' : mark(src.maxStamp - w.wait - 1));
    if (b) {
      if (b.idle) return `B is idle, so only A counts: ${own(a)}`;
      if (a.idle) return `A is idle, so only B counts: ${own(b)}`;
      return narrow ? `lower of A ${own(a)} and B ${own(b)}` : `each source: newest − ${s(w.wait)}. A ${own(a)}, B ${own(b)}. Job takes the lower.`;
    }
    if (a.maxStamp === null) return `watermark = newest stamp − ${s(w.wait)}`;
    if (a.maxStamp < w.wait) return `newest ${s(a.maxStamp)} − wait ${s(w.wait)}: still below 0`;
    return `newest ${s(a.maxStamp)} − wait ${s(w.wait)} = ${mark(a.maxStamp - w.wait - 1)}`;
  };

  const recent = w.recent.slice(narrow ? -7 : -8);

  return (
    <SketchSvg width={g.width} height={HEIGHT} label={`Events with the second they happened printed on them, three 10 second windows, and ${clock ? 'the job clock' : 'the watermark line'}`}>
      <HandText x={6} y={HEADER_Y} size={14} anchor="start" mono>
        {`job clock ${Math.floor(w.t / 1000)} s`}
      </HandText>
      <HandText x={g.width - 6} y={HEADER_Y} size={14} anchor="end" color="var(--muted)">
        {clock ? 'axis: arrival time (job clock)' : 'axis: event time (the stamp)'}
      </HandText>
      {w.sources.map((src, i) => (
        <SourceBox key={src.name} g={g} w={w} src={src} i={i} />
      ))}
      {offline.slice(0, 1).map((f) => (
        <Offline key={f.id} g={g} f={f} />
      ))}

      {shown.map((index) => {
        const lo = x(index * SIZE_MS);
        if (lo + g.bucket <= g.left + 1 || lo >= right - 1) return null;
        const boxLeft = Math.max(g.left, lo + 3);
        const boxRight = Math.min(right, lo + g.bucket - 3);
        const center = lo + g.bucket / 2;
        const r = results(index);
        const room = center > g.left + 40 && center < right - 40;
        const tone = r.wrong ? 'var(--bad)' : r.closed ? 'var(--ok)' : 'var(--muted)';
        return (
          <g key={index}>
            <rect x={boxLeft} y={BUCKET_TOP} width={boxRight - boxLeft} height={AXIS_Y - BUCKET_TOP} rx={8} fill={r.closed ? tone : 'var(--surface)'} fillOpacity={r.closed ? 0.09 : 0.6} stroke={tone} strokeWidth={r.wrong ? 3 : r.closed ? 2.2 : 1.4} strokeDasharray={r.wrong ? '2 5' : r.closed ? undefined : '6 5'} strokeLinecap={r.wrong ? 'round' : undefined} />
            {room && (
              <>
                <HandText x={center} y={RESULT_Y - 8} size={16} color={tone}>
                  {r.text}
                </HandText>
                {r.note && (
                  <HandText x={center} y={RESULT_Y + 11} size={14} color="var(--bad)">
                    {r.note}
                  </HandText>
                )}
                {r.sent && (
                  <HandText x={center} y={RESULT_Y + (r.note ? 30 : 11)} size={14} color="var(--muted)">
                    {r.sent}
                  </HandText>
                )}
              </>
            )}
          </g>
        );
      })}

      {Array.from({ length: SHOWN + 2 }, (_, k) => (first + k) * SIZE_MS).map((ms) =>
        x(ms) >= g.left - 1 && x(ms) <= right + 1 ? (
          <HandText key={ms} x={Math.max(g.left + 8, Math.min(right - 12, x(ms)))} y={AXIS_Y + 16} size={14} color="var(--muted)">
            {s(ms)}
          </HandText>
        ) : null,
      )}
      <line x1={g.left} x2={right} y1={AXIS_Y} y2={AXIS_Y} stroke="var(--muted)" strokeWidth={1.4} />

      {hasLine && (
        <g>
          <line x1={lineX} x2={lineX} y1={BUCKET_TOP - 10} y2={AXIS_Y} stroke={tv(lineTone)} strokeWidth={clock ? 1.8 : 3} strokeDasharray={clock ? '7 5' : undefined} />
          <path d={`M ${lineX} ${AXIS_Y + 27} l 7 10 h -14 z`} fill={tv(lineTone)} />
        </g>
      )}
      {behind ? (
        <HandText x={g.left} y={AXIS_Y + 48} size={narrow ? 14 : 16} anchor="start" color="var(--accent)">
          {`← watermark ${mark(w.wm)}, ${waiting} older ${waiting === 1 ? 'window' : 'windows'} still open`}
        </HandText>
      ) : (
        <HandText x={Math.max(g.left + 62, Math.min(g.width - 70, lineX))} y={AXIS_Y + 48} size={16} color={tv(lineTone)}>
          {lineLabel}
        </HandText>
      )}

      {shown.map((index) => {
        const chips = wins.get(index)?.chips ?? [];
        const spots = places(index, chips);
        const { closed } = results(index);
        return chips.map((c, k) => {
          const [cx, cy, row] = spots[k];
          if (cx < g.left || cx > right) return null;
          // A full stack: the top place shows how many more there are.
          const above = spots.filter(([ox, , r]) => r >= ROWS && Math.abs(ox - cx) < g.chip + 1).length;
          if (row >= ROWS) return null;
          const wrong = clock && windowOf(c.stamp) !== index;
          return (
            <g key={c.id}>
              <Stamp x={cx} y={cy} size={g.chip} stamp={c.stamp} tone={wrong ? 'bad' : closed ? 'ok' : 'fg'} dashed={wrong} />
              {row === ROWS - 1 && above > 0 && (
                <HandText x={cx} y={cy - g.chip / 2 - 9} size={14}>
                  {`+${above}`}
                </HandText>
              )}
            </g>
          );
        });
      })}

      {flying.map((p) => (lateIds.has(p.f.id) ? null : <Stamp key={p.f.id} x={p.x} y={p.y} size={g.chip} stamp={p.f.stamp} tone="fg" />))}

      <HandText x={g.width / 2} y={FORMULA_Y} size={14} color="var(--muted)">
        {formula()}
      </HandText>

      {!clock && (
        <g>
          <HandText x={g.left} y={LATE_LABEL_Y} size={14} anchor="start" color={w.lateCount ? 'var(--bad)' : 'var(--muted)'}>
            {`late, dropped: ${w.lateCount}`}
          </HandText>
          {w.late.map((c, k) => {
            const [cx, cy] = lateSpot(c, k);
            return (
              <g key={c.id}>
                <Stamp x={cx} y={cy} size={g.chip} stamp={c.stamp} tone="bad" dashed />
                <path d={`M ${cx + g.chip / 2 - 3} ${cy - g.chip / 2 - 5} l 9 9 m 0 -9 l -9 9`} stroke="var(--bad)" strokeWidth={2} fill="none" />
              </g>
            );
          })}
        </g>
      )}

      <HandText x={g.left} y={narrow ? STRIP_Y - 14 : STRIP_Y} size={14} anchor="start" color="var(--muted)">
        arrived in this order:
      </HandText>
      {recent.map((c, k) => {
        const cx = (narrow ? 22 : 210) + k * (narrow ? 40 : 42);
        const cy = narrow ? STRIP_Y + 10 : STRIP_Y;
        return (
          <g key={c.id}>
            <HandText x={cx} y={cy} size={14} mono color={c.missed ? 'var(--bad)' : c.ooo ? 'var(--warn)' : 'var(--fg)'}>
              {String(c.stamp / 1000)}
            </HandText>
            {c.ooo && <line x1={cx - 9} x2={cx + 9} y1={cy + 12} y2={cy + 12} stroke={c.missed ? 'var(--bad)' : 'var(--warn)'} strokeWidth={2} />}
          </g>
        );
      })}
    </SketchSvg>
  );
}
