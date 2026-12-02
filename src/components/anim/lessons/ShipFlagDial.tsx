import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchEllipse, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';
import { TONE, type Tone } from '../FlowDiagram';

/**
 * One codebase, two paths, one dial. Each of 100 users has a fixed bucket from 0 to 99.
 * A user sees the new path when their bucket is below the dial. The bucket never changes for a user.
 * This picture scrambles the user number with a simple rule so the buckets look spread out. A real system hashes the user id.
 */

const bucketOf = (id: number) => (id * 37 + 11) % 100;
const ASHA = 98; // bucket 37

interface Step {
  caption: string;
  dial: number;
  bad?: boolean;
  removed?: boolean;
  headline: string;
  headTone: Tone;
}

const steps: Step[] = [
  {
    caption:
      'The new checkout code is already deployed on every server, but it is switched off. The flag is set to 0%, so every user takes the old path. Each dot is a user. Each user has a fixed bucket number from 0 to 99, worked out from the user id. Asha is the ringed dot. Her bucket is 37.',
    dial: 0,
    headline: 'Flag at 0%: nobody sees the new checkout',
    headTone: 'muted',
  },
  {
    caption: 'Set the flag to 1%. The rule is "new path if your bucket is below the dial". Only the user with bucket 0 sees the new checkout. Everyone else is unchanged.',
    dial: 1,
    headline: 'Flag at 1%',
    headTone: 'accent',
  },
  {
    caption: 'Raise it to 10%. Buckets 0 to 9 see the new checkout. The user from the last step is still in. Asha is not, because 37 is not below 10.',
    dial: 10,
    headline: 'Flag at 10%',
    headTone: 'accent',
  },
  {
    caption: 'Raise it to 50%. Now Asha is in, because 37 is below 50. No user ever left the group. Raising the dial only adds users, so nobody flips back and forth between old and new.',
    dial: 50,
    headline: 'Flag at 50%: Asha joins',
    headTone: 'accent',
  },
  {
    caption: 'Monitoring shows errors from the new checkout. Half of the users hit them.',
    dial: 50,
    bad: true,
    headline: 'A bug shows up at 50%',
    headTone: 'bad',
  },
  {
    caption: 'Use the kill switch: set the dial back to 0%. The flag service tells the servers, and everyone is back on the old path at once. No new deploy was needed. That is why a flag can undo a bad release faster than a rollback.',
    dial: 0,
    headline: 'Kill switch: back to 0%',
    headTone: 'ok',
  },
  {
    caption: 'The team fixes the bug and deploys the fix, still behind the flag. Then they raise the dial in steps again. Here the flag reaches 100% and every user sees the new checkout.',
    dial: 100,
    headline: 'Flag at 100%',
    headTone: 'ok',
  },
  {
    caption: 'The job is not done. Now delete the flag and the old code path in a normal deploy. A flag left behind is a second code path that nobody tests. Old flags are a risk. The incident later in this lesson shows how.',
    dial: 100,
    removed: true,
    headline: 'Clean-up: the flag is removed',
    headTone: 'ok',
  },
];

const COLS = 20;
const GX = 60;
const GP = 30;
const GY = 100;

export default function ShipFlagDial() {
  return (
    <AnimFrame title="A flag rolls out to more users and never flips anyone back" steps={steps} interval={4200}>
      {(_, st) => {
        const trackX = 60;
        const trackW = 600;
        const fillW = (st.dial / 100) * trackW;
        const newCount = st.dial;
        const dialTone = st.bad ? 'var(--bad)' : 'var(--accent)';
        return (
          <SketchSvg width={720} height={336} label="One hundred users in a grid. A flag dial raises the share of users who see the new checkout.">
            <HandText x={24} y={24} size={TEXT_SIZES.heading} anchor="start" color={TONE[st.headTone]}>
              {st.headline}
            </HandText>
            <HandText x={696} y={24} size={TEXT_SIZES.note} anchor="end" color="var(--muted)">
              {st.removed ? 'one code path' : `old path: ${100 - newCount}   new path: ${newCount}`}
            </HandText>
            {Array.from({ length: 100 }).map((_, id) => {
              const row = Math.floor(id / COLS);
              const col = id % COLS;
              const inNew = bucketOf(id) < st.dial;
              const cx = GX + col * GP;
              const cy = GY + row * 34;
              const stroke = inNew ? (st.bad ? 'var(--bad)' : 'var(--accent)') : 'var(--fg)';
              const fill = inNew ? (st.bad ? 'var(--bad)' : 'var(--accent)') : 'var(--surface)';
              return <SketchEllipse key={id} cx={cx} cy={cy} w={18} h={18} seed={seedOf(`u${id}`)} stroke={stroke} fill={fill} />;
            })}
            <SketchEllipse
              cx={GX + (ASHA % COLS) * GP}
              cy={GY + Math.floor(ASHA / COLS) * 34}
              w={30}
              h={30}
              seed={seedOf('asha')}
              stroke="var(--fg)"
              strokeWidth={2.2}
            />
            <HandText x={GX + (ASHA % COLS) * GP} y={GY + Math.floor(ASHA / COLS) * 34 + 30} size={TEXT_SIZES.note} color="var(--muted)">
              Asha, bucket 37
            </HandText>

            <HandText x={trackX} y={276} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              {st.removed ? 'flag deleted' : 'flag dial'}
            </HandText>
            <SketchBox cx={trackX + trackW / 2} cy={304} w={trackW} h={26} r={6} seed={seedOf('track')} stroke="var(--muted)" dashed={st.removed} />
            {fillW > 6 && !st.removed && <SketchBox cx={trackX + fillW / 2} cy={304} w={fillW} h={26} r={6} seed={seedOf(`fill${st.dial}${st.bad}`)} stroke={dialTone} fill={dialTone} />}
            <HandText x={trackX + trackW + 14} y={304} size={TEXT_SIZES.label} anchor="start" color={st.removed ? 'var(--muted)' : dialTone}>
              {st.removed ? 'gone' : `${st.dial}%`}
            </HandText>
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
