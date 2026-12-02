import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';
import { TONE, type Tone } from '../FlowDiagram';

/**
 * A lock queue on one table. One slow read holds a read lock. A schema change needs an exclusive lock and waits.
 * In PostgreSQL, a request that conflicts with a waiting request waits behind it, so later reads and writes pile up.
 * lock_timeout makes the waiting change give up, and the queue drains.
 */

type Status = 'running' | 'waiting' | 'gone' | 'done';
interface Req {
  id: string;
  label: string;
  status: Status;
  bad?: boolean;
}

interface Step {
  caption: string;
  headline: string;
  headTone: Tone;
  reqs: Req[];
  app: string;
  appTone: Tone;
}

const steps: Step[] = [
  {
    caption:
      'A shop database table, orders. Short reads and writes arrive all day. Each one takes a lock on the table for a moment and lets go. A lock is a rule that makes one query wait while another is using the same data. Reads and writes at the same time do not block each other here.',
    headline: 'Normal day: short queries, no waiting',
    headTone: 'ok',
    reqs: [
      { id: 'checkout', label: 'Checkout insert', status: 'running' },
      { id: 'login', label: 'Login read', status: 'running' },
    ],
    app: 'app: healthy',
    appTone: 'ok',
  },
  {
    caption:
      'A slow report query starts. It reads the table for a long time. A read takes a weak lock, called an access share lock. Other reads and writes can still run beside it, so the app is still fine.',
    headline: 'A slow report holds a read lock',
    headTone: 'warn',
    reqs: [
      { id: 'report', label: 'Slow report', status: 'running' },
      { id: 'checkout', label: 'Checkout insert', status: 'running' },
    ],
    app: 'app: healthy',
    appTone: 'ok',
  },
  {
    caption:
      'A developer runs a schema change, ALTER TABLE. It needs the strongest lock, an access exclusive lock, which conflicts with every other lock, even a read. The report holds a read lock, so the change must wait for it. The change itself would take only a moment.',
    headline: 'The schema change waits for the report',
    headTone: 'warn',
    reqs: [
      { id: 'report', label: 'Slow report', status: 'running' },
      { id: 'alter', label: 'ALTER TABLE', status: 'waiting' },
    ],
    app: 'app: healthy',
    appTone: 'ok',
  },
  {
    caption:
      'Now new queries arrive. A checkout insert and a login read could run beside the report, but each one conflicts with the waiting change, so each one joins the line behind it. The line is first come, first served. Every query on this table now waits, and the app stalls, because of a change that has not even started.',
    headline: 'Everyone queues behind the waiting change',
    headTone: 'bad',
    reqs: [
      { id: 'report', label: 'Slow report', status: 'running' },
      { id: 'alter', label: 'ALTER TABLE', status: 'waiting', bad: true },
      { id: 'checkout', label: 'Checkout insert', status: 'waiting', bad: true },
      { id: 'login', label: 'Login read', status: 'waiting', bad: true },
    ],
    app: 'app: stalled',
    appTone: 'bad',
  },
  {
    caption:
      'The fix is a lock timeout. The setting lock_timeout tells the database to abort a statement that waits too long for a lock. The change gives up. The line behind it is free, and the checkout and login queries run. The app recovers. Nothing was changed, so nothing is half done.',
    headline: 'lock_timeout: the change gives up, the line drains',
    headTone: 'ok',
    reqs: [
      { id: 'report', label: 'Slow report', status: 'running' },
      { id: 'alter', label: 'ALTER TABLE', status: 'gone' },
      { id: 'checkout', label: 'Checkout insert', status: 'running' },
      { id: 'login', label: 'Login read', status: 'running' },
    ],
    app: 'app: recovering',
    appTone: 'warn',
  },
  {
    caption:
      'Try again later, when no long query holds the table. The change gets its lock at once, finishes quickly, and lets go. The queries behind it wait only for that short time. If it times out again, retry with a pause. A quick change that runs behind a slow query is what causes the outage, not the change itself.',
    headline: 'Retry at a quiet moment',
    headTone: 'ok',
    reqs: [
      { id: 'alter', label: 'ALTER TABLE', status: 'done' },
      { id: 'checkout', label: 'Checkout insert', status: 'running' },
      { id: 'login', label: 'Login read', status: 'running' },
    ],
    app: 'app: healthy',
    appTone: 'ok',
  },
];

const SLOT_X = [100, 270, 440, 610];

export default function ShipMigrateLockQueue() {
  return (
    <AnimFrame title="A waiting schema change blocks the whole table" steps={steps} interval={5200}>
      {(_, st) => (
        <SketchSvg width={720} height={260} label="A line of queries for one table lock. A schema change waits behind a slow read, and later queries wait behind the change.">
          <HandText x={24} y={22} size={TEXT_SIZES.heading} anchor="start" color={TONE[st.headTone]}>
            {st.headline}
          </HandText>
          <HandText x={24} y={62} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
            front of the line
          </HandText>
          <HandText x={696} y={62} size={TEXT_SIZES.note} anchor="end" color="var(--muted)">
            back of the line
          </HandText>
          {st.reqs.map((r, k) => {
            const x = SLOT_X[k];
            const gone = r.status === 'gone';
            const tone =
              gone ? 'var(--muted)' : r.status === 'running' ? 'var(--ok)' : r.status === 'done' ? 'var(--ok)' : r.bad ? 'var(--bad)' : 'var(--warn)';
            const word = r.status === 'running' ? 'running' : r.status === 'waiting' ? 'waiting' : r.status === 'done' ? 'done' : 'gave up';
            return (
              <g key={r.id}>
                <SketchBox cx={x} cy={120} w={150} h={60} r={8} seed={seedOf(`req${r.id}${r.status}`)} stroke={tone} fill={gone ? undefined : tone} dashed={r.status === 'waiting' || gone} strokeWidth={r.status === 'waiting' ? 1.4 : 2.2} />
                <HandText x={x} y={120} size={TEXT_SIZES.label} color={gone ? 'var(--muted)' : undefined}>
                  {r.label}
                </HandText>
                <HandText x={x} y={166} size={TEXT_SIZES.note} color={tone}>
                  {word}
                </HandText>
              </g>
            );
          })}
          <HandText x={24} y={222} size={TEXT_SIZES.label} anchor="start" color={TONE[st.appTone]}>
            {st.app}
          </HandText>
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
