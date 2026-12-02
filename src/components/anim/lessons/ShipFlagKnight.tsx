import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';
import { TONE, type Tone } from '../FlowDiagram';

/**
 * Knight Capital, 1 August 2012, as the SEC order tells it. Eight servers run the order router.
 * Seven got the new code. One did not, and still had old, unused code that the same flag could wake.
 */

type Phase = 'before' | 'deploy' | 'flag' | 'result' | 'cost';

interface Step {
  caption: string;
  phase: Phase;
  headline: string;
  headTone: Tone;
}

const steps: Step[] = [
  {
    caption:
      'Eight servers route customer orders. Each one still holds old code for a feature that the firm stopped using years earlier. The old code is dead code: still there, still able to run, but nobody uses it. A flag in the program used to switch that old feature on.',
    phase: 'before',
    headline: 'Old code, unused, still on all eight servers',
    headTone: 'muted',
  },
  {
    caption:
      'The team writes new code for a new feature. It reuses the same flag, so that "yes" now means "run the new feature". The plan was to delete the old code. The new code goes onto the servers in stages. A technician misses one server. That server keeps the old code and gets no new code.',
    phase: 'deploy',
    headline: 'New code reaches seven servers, not eight',
    headTone: 'warn',
  },
  {
    caption: 'On launch day, orders from customers who can use the new feature arrive with the flag set to "yes". The flag travels inside each order. To the team, "yes" means one thing: run the new feature.',
    phase: 'flag',
    headline: 'Orders arrive with the flag set to "yes"',
    headTone: 'accent',
  },
  {
    caption:
      'Seven servers read "yes" and run the new feature correctly. The eighth server reads the same "yes". On that server "yes" still means the old feature, and the old code wakes up. It keeps sending small orders to the market without stopping when the big order is filled.',
    phase: 'result',
    headline: 'The same "yes" means two things',
    headTone: 'bad',
  },
  {
    caption:
      'For 212 incoming orders, the old code sent millions of orders to the market: 4 million executions in 154 stocks, over 397 million shares, in about 45 minutes. The firm lost $460 million. Our reading: the safe way is to delete the old code first, give the new feature a new flag name, and check that every server holds the new code before the flag can be "yes".',
    phase: 'cost',
    headline: 'About 45 minutes. $460 million.',
    headTone: 'bad',
  },
];

const XS = Array.from({ length: 8 }, (_, k) => 78 + k * 80.5);

export default function ShipFlagKnight() {
  return (
    <AnimFrame title="One flag, two meanings, eight servers" steps={steps} interval={4600}>
      {(_, st) => {
        const showFlag = st.phase === 'flag' || st.phase === 'result' || st.phase === 'cost';
        const hasResult = st.phase === 'result' || st.phase === 'cost';
        return (
          <SketchSvg width={720} height={300} label="Eight servers. A flag set to yes starts new code on seven servers and old dead code on the eighth.">
            <HandText x={24} y={24} size={TEXT_SIZES.heading} anchor="start" color={TONE[st.headTone]}>
              {st.headline}
            </HandText>
            {showFlag && (
              <>
                <SketchBox cx={360} cy={78} w={220} h={44} r={8} seed={seedOf('flagbox')} stroke="var(--accent)" strokeWidth={2.2} />
                <HandText x={360} y={78} size={TEXT_SIZES.label}>
                  order flag = yes
                </HandText>
                {XS.map((x, k) => (
                  <SketchArrow key={k} points={[[360 + (x - 360) * 0.25, 104], [x, 134]]} stroke="var(--accent)" seed={seedOf(`fa${k}`)} />
                ))}
              </>
            )}
            {XS.map((x, k) => {
              const missed = k === 7;
              const hasNew = st.phase !== 'before' && !missed;
              const tone = hasResult ? (missed ? 'var(--bad)' : 'var(--ok)') : 'var(--fg)';
              return (
                <g key={k}>
                  <SketchBox
                    cx={x}
                    cy={160}
                    w={64}
                    h={44}
                    r={8}
                    seed={seedOf(`srv${k}`)}
                    stroke={tone}
                    fill={hasResult ? tone : undefined}
                    dashed={missed && st.phase !== 'before'}
                    strokeWidth={hasResult && missed ? 2.2 : 1.4}
                  />
                  <HandText x={x} y={160} size={TEXT_SIZES.label}>
                    {`S${k + 1}`}
                  </HandText>
                  <HandText x={x} y={198} size={TEXT_SIZES.note} color={missed && st.phase !== 'before' ? 'var(--bad)' : 'var(--muted)'}>
                    {st.phase === 'before' ? 'old code' : hasNew ? 'new code' : 'old only'}
                  </HandText>
                  {hasResult && (
                    <HandText x={x} y={230} size={TEXT_SIZES.note} color={missed ? 'var(--bad)' : 'var(--ok)'}>
                      {missed ? 'old path' : 'new path'}
                    </HandText>
                  )}
                </g>
              );
            })}
            {hasResult && (
              <HandText x={XS[7]} y={262} size={TEXT_SIZES.note} anchor="middle" color="var(--bad)">
                runs wild
              </HandText>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
