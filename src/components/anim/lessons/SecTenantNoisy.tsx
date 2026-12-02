import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type T = 'A' | 'B' | 'C';
type Wait = 'short' | 'long' | 'import';

interface Step {
  caption: string;
  mode: 'shared' | 'split';
  /** Shared mode: jobs waiting, front of the queue first. */
  queue?: T[];
  /** Split mode: jobs waiting in each tenant’s own queue. */
  lanes?: Record<T, number>;
  workers: (T | null)[];
  /** B and C jobs stuck behind A. */
  stuck?: boolean;
  waits: Partial<Record<T, Wait>>;
  note?: string;
}

const steps: Step[] = [
  {
    caption:
      'A small company B, a small company C and a big company A share one queue of jobs and three workers. Each job is one piece of work, such as one report to build. Jobs come in a trickle and are served in order. A small job waits only a moment.',
    mode: 'shared',
    queue: ['A', 'B'],
    workers: ['B', 'A', 'C'],
    waits: { B: 'short', C: 'short' },
  },
  {
    caption:
      'Company A starts a bulk import. It adds ten jobs at once. They go to the back of the same queue and fill it. All three workers now take A’s jobs one after another.',
    mode: 'shared',
    queue: ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A'],
    workers: ['A', 'A', 'B'],
    waits: { B: 'short', C: 'short' },
  },
  {
    caption:
      'B and C each send one small job. The jobs go to the back of the line, behind all of A’s jobs. The workers are busy, and the line is first come first served. B and C wait a long time for a few seconds of work. To them the whole product looks slow, and neither did anything unusual. This is the noisy neighbour.',
    mode: 'shared',
    queue: ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'B', 'C'],
    workers: ['A', 'A', 'A'],
    stuck: true,
    waits: { B: 'long', C: 'long' },
  },
  {
    caption:
      'The fix: each tenant gets its own queue, and the workers take turns between queues. A may also use only one worker at a time. B’s and C’s jobs are served right away. A’s import keeps running on its one worker.',
    mode: 'split',
    lanes: { A: 9, B: 0, C: 0 },
    workers: ['A', 'B', 'C'],
    waits: { B: 'short', C: 'short', A: 'import' },
  },
  {
    caption:
      'Add a limit at the front door too. Each tenant may add only so many jobs per minute. Beyond that, the system refuses new jobs or slows them down, as a rate limiter does. A’s queue stays bounded, and A learns early that it must send the rest later. A pays for this with a slower import. B and C pay nothing.',
    mode: 'split',
    lanes: { A: 4, B: 0, C: 0 },
    workers: ['A', null, null],
    waits: { B: 'short', C: 'short', A: 'import' },
    note: 'extra jobs refused',
  },
];

const LANE_Y: Record<T, number> = { A: 74, B: 118, C: 162 };
const FRONT_X = 470;
const SLOT = 40;
const slotX = (k: number) => FRONT_X - k * SLOT;
const WORKER_X = 625;
const BARS: { t: T; y: number; label: string }[] = [
  { t: 'B', y: 262, label: 'B waits' },
  { t: 'C', y: 294, label: 'C waits' },
  { t: 'A', y: 326, label: 'A import' },
];
const BAR_W: Record<Wait, number> = { short: 40, long: 400, import: 260 };
const BAR_TONE: Record<Wait, string> = { short: 'var(--ok)', long: 'var(--bad)', import: 'var(--warn)' };

function Cell({ t, k, y, bad, id }: { t: T; k: number; y: number; bad?: boolean; id: string }) {
  return (
    <g>
      <SketchBox cx={slotX(k)} cy={y} w={34} h={30} r={6} seed={seedOf(id)} stroke={bad ? 'var(--bad)' : 'var(--fg)'} fill={bad ? 'var(--bad)' : undefined} fillStyle="solid" />
      <HandText x={slotX(k)} y={y + 1} size={TEXT_SIZES.label}>
        {t}
      </HandText>
    </g>
  );
}

export default function SecTenantNoisy() {
  return (
    <AnimFrame title="Noisy neighbour: one queue against one queue per tenant" steps={steps} interval={5200}>
      {(_, s) => {
        const rows = s.mode === 'shared' ? [118] : [74, 118, 162];
        return (
          <SketchSvg width={720} height={356} label="A bulk import from tenant A fills a shared queue and delays tenants B and C, until each tenant gets its own queue">
            <HandText x={30} y={30} size={TEXT_SIZES.heading} anchor="start" color="var(--muted)">
              {s.mode === 'shared' ? 'One shared queue' : 'One queue per tenant'}
            </HandText>

            {rows.map((y) => (
              <SketchBox key={y} cx={270} cy={y} w={440} h={40} r={8} dashed stroke="var(--muted)" seed={seedOf(`strip-${s.mode}-${y}`)} />
            ))}

            {s.mode === 'shared' &&
              s.queue!.map((t, k) => <Cell key={`${k}`} t={t} k={k} y={118} id={`sq-${k}-${t}`} bad={s.stuck && t !== 'A'} />)}

            {s.mode === 'split' &&
              (['A', 'B', 'C'] as T[]).map((t) => (
                <g key={t}>
                  <HandText x={28} y={LANE_Y[t]} size={TEXT_SIZES.heading} anchor="start" color="var(--muted)">
                    {t}
                  </HandText>
                  {Array.from({ length: s.lanes![t] }).map((_, k) => (
                    <Cell key={k} t={t} k={k} y={LANE_Y[t]} id={`lane-${t}-${k}`} />
                  ))}
                </g>
              ))}

            {s.mode === 'split' && s.note && (
              <HandText x={320} y={LANE_Y.A} size={TEXT_SIZES.note} anchor="end" color="var(--bad)">
                {s.note}
              </HandText>
            )}

            {[74, 118, 162].map((y, wi) => {
              const w = s.workers[wi];
              const idle = w === null;
              return (
                <g key={y}>
                  <SketchArrow
                    points={s.mode === 'shared' ? [[FRONT_X + 26, 118], [WORKER_X - 76, y]] : [[FRONT_X + 26, y], [WORKER_X - 76, y]]}
                    stroke="var(--muted)"
                    seed={seedOf(`wa-${s.mode}-${wi}`)}
                  />
                  <SketchBox cx={WORKER_X} cy={y} w={124} h={34} r={8} seed={seedOf(`worker-${wi}`)} dashed={idle} stroke={idle ? 'var(--muted)' : 'var(--fg)'} />
                  <HandText x={WORKER_X} y={y + 1} size={TEXT_SIZES.label} color={idle ? 'var(--muted)' : 'var(--fg)'}>
                    {idle ? 'worker: free' : `worker: ${w}`}
                  </HandText>
                </g>
              );
            })}

            <HandText x={30} y={226} size={TEXT_SIZES.heading} anchor="start" color="var(--muted)">
              Waiting time of one small job
            </HandText>
            {BARS.map(({ t, y, label }) => {
              const wait = s.waits[t];
              if (!wait) return null;
              const w = BAR_W[wait];
              return (
                <g key={t}>
                  <HandText x={30} y={y} size={TEXT_SIZES.note} anchor="start">
                    {label}
                  </HandText>
                  <SketchBox cx={120 + w / 2} cy={y} w={w} h={22} r={6} seed={seedOf(`bar-${t}-${wait}`)} stroke={BAR_TONE[wait]} fill={BAR_TONE[wait]} fillStyle="solid" />
                </g>
              );
            })}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
