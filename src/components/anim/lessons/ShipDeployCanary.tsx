import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';
import { TONE, type Tone } from '../FlowDiagram';

/**
 * A canary catches a bad version. Twenty servers, one of them runs version 2 (about 1 request in 20, example numbers).
 * The chart compares the error rate of the canary with the control (the other servers) over the same minutes.
 * The values are invented for the picture. Each step reveals more of the same fixed series.
 */

const CONTROL = [2, 2, 3, 2, 2, 3, 2, 2, 3, 2, 2];
const CANARY = [2, 3, 2, 2, 2, 2, 12, 40, 46, 3, 2];
const THRESHOLD = 10;

type Cell = 'o' | 'n' | 'b';

interface Step {
  caption: string;
  points: number; // how many chart points are revealed (0, or 3 and up)
  canary: Cell;
  headline: string;
  headTone: Tone;
}

const steps: Step[] = [
  {
    caption:
      'Twenty servers run version 1. Real users send requests to all of them. The goal is to put version 2 in front of real users, but to risk as few of them as possible.',
    points: 0,
    canary: 'o',
    headline: 'All servers run version 1',
    headTone: 'muted',
  },
  {
    caption:
      'Canary: put version 2 on one server. The load balancer keeps sending it traffic, about 1 request in 20 in this example. The other 19 servers are the control. The chart will compare the two groups over the same minutes.',
    points: 3,
    canary: 'n',
    headline: 'One canary, nineteen control',
    headTone: 'accent',
  },
  {
    caption:
      'Time passes. Both lines stay low and close together, so the canary looks as healthy as the control. This waiting time is bake time. Some failures need minutes or hours to show, such as a slow memory leak.',
    points: 6,
    canary: 'n',
    headline: 'Bake time: watch, do not rush',
    headTone: 'ok',
  },
  {
    caption:
      'A request reaches a code path that version 2 got wrong. Only the canary runs that code, so only its error line climbs. The control stays flat. The control line shows the problem is not a busy afternoon or a broken database. It is version 2.',
    points: 9,
    canary: 'b',
    headline: 'Canary errors climb, control flat',
    headTone: 'bad',
  },
  {
    caption:
      'The error rate crossed the alarm line, so the deploy system acts without waiting for a person. It sends the canary server back to version 1 and stops the rollout. This is automatic rollback.',
    points: 10,
    canary: 'o',
    headline: 'Alarm fires, rollback starts',
    headTone: 'warn',
  },
  {
    caption:
      'Errors fall back to normal. About 1 request in 20 failed, for a few minutes. Nineteen of twenty servers never ran version 2. A rollout to every server at once would have failed every request until someone rolled it back.',
    points: 11,
    canary: 'o',
    headline: 'Small blast radius, small cost',
    headTone: 'ok',
  },
];

const GX = 30; // grid left
const PITCH = 32;
const CH = { x0: 420, x1: 690, y0: 60, y1: 220 }; // chart box
const MAX_V = 50;

const px = (i: number) => CH.x0 + 14 + (i / 10) * (CH.x1 - CH.x0 - 28);
const py = (v: number) => CH.y1 - 10 - (v / MAX_V) * (CH.y1 - CH.y0 - 24);

export default function ShipDeployCanary() {
  return (
    <AnimFrame title="A canary catches a bad version" steps={steps} interval={4200}>
      {(i, st) => {
        const ctl = CONTROL.slice(0, st.points).map((v, k) => [px(k), py(v)] as [number, number]);
        const can = CANARY.slice(0, st.points).map((v, k) => [px(k), py(v)] as [number, number]);
        const canTone = st.canary === 'b' || (st.points >= 8 && st.points <= 10) ? 'var(--bad)' : 'var(--accent)';
        return (
          <SketchSvg width={720} height={290} label="Twenty servers with one canary, and a chart of canary and control error rates">
            <HandText x={24} y={24} size={TEXT_SIZES.heading} anchor="start" color={TONE[st.headTone]}>
              {st.headline}
            </HandText>
            {Array.from({ length: 20 }).map((_, k) => {
              const row = Math.floor(k / 10);
              const col = k % 10;
              const isCanary = k === 0;
              const state: Cell = isCanary ? st.canary : 'o';
              const stroke = state === 'n' ? 'var(--accent)' : state === 'b' ? 'var(--bad)' : 'var(--fg)';
              const fill = state === 'n' ? 'var(--accent)' : state === 'b' ? 'var(--bad)' : 'var(--surface)';
              return (
                <SketchBox
                  key={k}
                  cx={GX + 15 + col * PITCH}
                  cy={90 + row * 44}
                  w={26}
                  h={28}
                  r={6}
                  seed={seedOf(`srv${k}`)}
                  stroke={stroke}
                  fill={fill}
                  strokeWidth={isCanary && st.canary !== 'o' ? 2.2 : 1.4}
                />
              );
            })}
            <HandText x={GX + 15} y={150} size={TEXT_SIZES.note} anchor="start" color={st.canary === 'o' ? 'var(--muted)' : st.canary === 'b' ? 'var(--bad)' : 'var(--accent)'}>
              {st.points === 0 ? '' : st.canary === 'o' ? 'canary back on version 1' : 'canary'}
            </HandText>
            <HandText x={GX + 15 + PITCH} y={192} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              {st.points === 0 ? '20 servers, one version' : 'control: the other 19 servers'}
            </HandText>

            <SketchBox cx={(CH.x0 + CH.x1) / 2} cy={(CH.y0 + CH.y1) / 2} w={CH.x1 - CH.x0} h={CH.y1 - CH.y0} r={8} seed={seedOf('chart')} stroke="var(--muted)" />
            <HandText x={(CH.x0 + CH.x1) / 2} y={44} size={TEXT_SIZES.label}>
              Error rate over time
            </HandText>
            <SketchArrow points={[[CH.x0 + 8, py(THRESHOLD)], [CH.x1 - 8, py(THRESHOLD)]]} head="none" dashed stroke="var(--warn)" seed={seedOf('thr')} />
            <HandText x={CH.x1 - 10} y={py(THRESHOLD) - 11} size={TEXT_SIZES.note} anchor="end" color="var(--warn)">
              alarm line
            </HandText>
            {ctl.length >= 3 && <SketchArrow key={`c${i}`} points={ctl} head="none" stroke="var(--muted)" strokeWidth={2.2} seed={seedOf(`ctl${i}`)} />}
            {can.length >= 3 && <SketchArrow key={`k${i}`} points={can} head="none" stroke={canTone} strokeWidth={2.2} seed={seedOf(`can${i}`)} />}
            <HandText x={CH.x0 + 12} y={CH.y1 + 24} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              time
            </HandText>
            <SketchArrow points={[[CH.x0 + 60, CH.y1 + 24], [CH.x0 + 92, CH.y1 + 24]]} head="none" stroke="var(--muted)" strokeWidth={2.2} seed={seedOf('lgc')} />
            <HandText x={CH.x0 + 100} y={CH.y1 + 24} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              control
            </HandText>
            <SketchArrow points={[[CH.x0 + 170, CH.y1 + 24], [CH.x0 + 202, CH.y1 + 24]]} head="none" stroke="var(--accent)" strokeWidth={2.2} seed={seedOf('lgk')} />
            <HandText x={CH.x0 + 210} y={CH.y1 + 24} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              canary
            </HandText>
            <HandText x={24} y={262} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              The error values in this picture are made up to show the shape.
            </HandText>
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
