import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

/**
 * A wallet's event log, read by two projections.
 * The balance view and the spend view are pure functions of the step. Events are never edited: a reversal is a new event.
 */

const EVENTS = [
  { n: 1, text: 'WalletOpened' },
  { n: 2, text: 'MoneyAdded ₹500' },
  { n: 3, text: 'PaymentSent ₹150 food' },
  { n: 4, text: 'PaymentSent ₹100 travel' },
  { n: 5, text: 'MoneyAdded ₹200' },
  { n: 6, text: 'PaymentSent ₹150 food' },
  { n: 7, text: 'PaymentReversed of 6' },
];

interface Step {
  caption: string;
  shown: number;
  fresh: number[];
  bal?: string;
  balNote?: string;
  spend?: string[];
  spendNote?: string;
  snapshot?: boolean;
  dim?: number[];
  replay?: number[];
  reversed?: number[];
  active?: 'bal' | 'spend';
}

const STEPS: Step[] = [
  { caption: 'A wallet starts with an empty log. Every change will be written as an event: a fact about something that already happened. Events are only ever added at the bottom.', shown: 0, fresh: [] },
  { caption: 'Two events are appended. The balance view is a program that reads the log from the top and keeps a running result. After events 1 and 2 it says ₹500. The balance is never stored as the truth. It is worked out from the events.', shown: 2, fresh: [1, 2], bal: '₹500', balNote: 'read up to event 2', active: 'bal' },
  { caption: 'A food payment arrives as event 3. The balance view does not start again. It remembers where it stopped, reads only event 3, and moves to ₹350.', shown: 3, fresh: [3], bal: '₹350', balNote: 'read up to event 3', active: 'bal' },
  { caption: 'A second view reads the same log from event 1. It ignores everything except payments and groups them by type. One log now feeds two different shapes of answer.', shown: 3, fresh: [], bal: '₹350', balNote: 'read up to event 3', spend: ['food ₹150'], spendNote: 'read up to event 3', active: 'spend' },
  { caption: 'Events 4 to 6 arrive. Both views catch up by reading them in order. Each view ends up in the state the events imply.', shown: 6, fresh: [4, 5, 6], bal: '₹300', balNote: 'read up to event 6', spend: ['food ₹300', 'travel ₹100'], spendNote: 'read up to event 6', active: 'bal' },
  { caption: 'The balance view crashes and restarts. Without help it would replay events 1 to 6. A snapshot saved after event 4 holds its state then (₹250). The view loads it and replays only events 5 and 6. The log stays the truth. The snapshot is only a shortcut.', shown: 6, fresh: [], bal: '₹300', balNote: 'snapshot at 4, then replay 5 and 6', spend: ['food ₹300', 'travel ₹100'], spendNote: 'read up to event 6', snapshot: true, dim: [1, 2, 3, 4], replay: [5, 6], active: 'bal' },
  { caption: 'The food payment in event 6 was a mistake. Event 6 is not edited or deleted. A new event 7 says "payment 6 was reversed". Both views apply it. The balance becomes ₹450 and food spend drops. The old event stays visible for audit.', shown: 7, fresh: [7], bal: '₹450', balNote: 'read up to event 7', spend: ['food ₹150', 'travel ₹100'], spendNote: 'read up to event 7', reversed: [6], active: 'bal' },
];

const W = 720;
const H = 330;
const LX = 169;
const LW = 290;
const RX = 560;
const RW = 270;
const rowY = (n: number) => 56 + (n - 1) * 36;

export default function DataEventLog() {
  return (
    <AnimFrame title="One event log, two views" steps={STEPS} interval={4800}>
      {(_, s) => {
        const spendOn = !!s.spend;
        return (
          <SketchSvg width={W} height={H} label="A wallet event log read by a balance view and a spend view, with a snapshot and a reversal event">
            <HandText x={24} y={24} size={TEXT_SIZES.heading} anchor="start" color="var(--muted)">
              Event log, append only
            </HandText>

            {EVENTS.slice(0, s.shown).map((e) => {
              const isFresh = s.fresh.includes(e.n);
              const isDim = s.dim?.includes(e.n);
              const isReplay = s.replay?.includes(e.n);
              const isRev = s.reversed?.includes(e.n);
              const stroke = isFresh || isReplay ? 'var(--accent)' : isRev ? 'var(--warn)' : isDim ? 'var(--muted)' : 'var(--fg)';
              return (
                <g key={e.n}>
                  <SketchBox cx={LX} cy={rowY(e.n)} w={LW} h={30} r={6} seed={seedOf(`ev-${e.n}`)} stroke={stroke} strokeWidth={isFresh || isReplay ? 2.2 : 1.4} fill={isRev ? 'var(--warn)' : undefined} />
                  <HandText x={36} y={rowY(e.n)} size={TEXT_SIZES.label} anchor="start" color={isDim ? 'var(--muted)' : 'var(--fg)'}>
                    {`${e.n}  ${e.text}`}
                  </HandText>
                </g>
              );
            })}

            {s.snapshot && (
              <SketchArrow points={[[24, 182], [314, 182]]} head="none" dashed stroke="var(--ok)" seed={seedOf('snap-line')} />
            )}

            <SketchArrow points={[[322, 84], [419, 84]]} head="end" stroke={s.active === 'bal' ? 'var(--accent)' : 'var(--muted)'} strokeWidth={s.active === 'bal' ? 2.2 : 1.4} seed={seedOf('arrow-bal')} dashed={!s.bal} />
            <SketchArrow points={[[322, 205], [419, 205]]} head="end" stroke={s.active === 'spend' ? 'var(--accent)' : 'var(--muted)'} strokeWidth={s.active === 'spend' ? 2.2 : 1.4} seed={seedOf('arrow-spend')} dashed={!spendOn} />

            <SketchBox cx={RX} cy={84} w={RW} h={84} r={8} seed={seedOf('view-bal')} dashed={!s.bal} stroke={s.active === 'bal' ? 'var(--accent)' : s.bal ? 'var(--fg)' : 'var(--muted)'} strokeWidth={s.active === 'bal' ? 2.2 : 1.4} />
            <HandText x={RX} y={60} size={TEXT_SIZES.note} color="var(--muted)">
              Balance view
            </HandText>
            <HandText x={RX} y={86} size={TEXT_SIZES.title}>
              {s.bal ?? 'not built yet'}
            </HandText>
            {s.balNote && (
              <HandText x={RX} y={110} size={TEXT_SIZES.note} color="var(--muted)">
                {s.balNote}
              </HandText>
            )}

            <SketchBox cx={RX} cy={205} w={RW} h={112} r={8} seed={seedOf('view-spend')} dashed={!spendOn} stroke={s.active === 'spend' ? 'var(--accent)' : spendOn ? 'var(--fg)' : 'var(--muted)'} strokeWidth={s.active === 'spend' ? 2.2 : 1.4} />
            <HandText x={RX} y={168} size={TEXT_SIZES.note} color="var(--muted)">
              Spend by type view
            </HandText>
            {s.spend ? (
              s.spend.map((line, i) => (
                <HandText key={line} x={RX} y={194 + i * 24} size={TEXT_SIZES.label}>
                  {line}
                </HandText>
              ))
            ) : (
              <HandText x={RX} y={205} size={TEXT_SIZES.label} color="var(--muted)">
                not built yet
              </HandText>
            )}
            {s.spendNote && (
              <HandText x={RX} y={244} size={TEXT_SIZES.note} color="var(--muted)">
                {s.spendNote}
              </HandText>
            )}

            {s.snapshot && (
              <g>
                <SketchBox cx={RX} cy={298} w={RW} h={36} r={8} seed={seedOf('snap-card')} stroke="var(--ok)" fill="var(--ok)" />
                <HandText x={RX} y={298} size={TEXT_SIZES.label}>
                  Snapshot: ₹250 at event 4
                </HandText>
              </g>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
