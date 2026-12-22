import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

interface Row {
  key: string;
  label: string;
  denom: string;
  c: number;
  t: number;
}

/** Illustrative counts per 1,000 chats started in each arm. */
const ROWS: Row[] = [
  { key: 'shown', label: 'Chats started', denom: 'the denominator', c: 1000, t: 1000 },
  { key: 'acc', label: 'Closed by bot', denom: 'per chat', c: 600, t: 720 },
  { key: 'edit', label: 'Came back', denom: 'per closed chat', c: 60, t: 216 },
  { key: 'kept', label: 'Stayed solved', denom: 'per chat', c: 540, t: 504 },
];

interface Step {
  caption: string;
  /** Rows revealed so far. */
  rows: number;
  verdict?: boolean;
}

const steps: Step[] = [
  { caption: 'Every conversation starts as one "chat started" event. Count it first. The bot cannot change this number by behaving differently, so it is a safe thing to divide by. Numbers are illustrative, per 1,000 chats in each arm.', rows: 1 },
  { caption: 'Closed by the bot with no human: 600 on the control, 720 on the new variant. A dashboard that stops here reports a 20% win. Most teams would ship.', rows: 2 },
  { caption: 'Came back within 7 days with the same problem: 60 on the control, 216 on the new variant. The new bot ends chats faster, but the customers return.', rows: 3 },
  { caption: 'Stayed solved: closed by the bot and no return. The control has 540. The new variant has 504. The new bot solves fewer problems than the old one.', rows: 4 },
  { caption: 'Verdict: the first signal rose 20% and the real outcome fell. The bot learned to end conversations, not to solve problems. Choose the signal closest to what the customer needs.', rows: 4, verdict: true },
];

const X0 = 29;
const BAR_X = 200;
const BAR_W = 400;
const PITCH = 58;
const Y0 = 70;

export default function Ai8OnlineFunnel() {
  return (
    <AnimFrame title="One chat, four signals: where the win goes" steps={steps} interval={5200}>
      {(_, s) => {
        const last = s.rows - 1;
        return (
          <SketchSvg width={720} height={330} label="Funnel of signals for two arms: chats started, closed by the bot, came back within 7 days, stayed solved.">
            <SketchBox cx={BAR_X + 7} cy={20} w={14} h={14} r={3} seed={seedOf('f-lc')} stroke="var(--muted)" fill="var(--muted)" />
            <HandText x={BAR_X + 20} y={22} anchor="start" size={TEXT_SIZES.note} color="var(--muted)">
              control
            </HandText>
            <SketchBox cx={BAR_X + 107} cy={20} w={14} h={14} r={3} seed={seedOf('f-lt')} stroke="var(--accent)" fill="var(--accent)" />
            <HandText x={BAR_X + 120} y={22} anchor="start" size={TEXT_SIZES.note} color="var(--muted)">
              new variant
            </HandText>
            {ROWS.map((r, i) => {
              const on = i < s.rows;
              const active = i === last && !s.verdict;
              const y = Y0 + i * PITCH;
              const wc = (r.c / 1000) * BAR_W;
              const wt = (r.t / 1000) * BAR_W;
              return (
                <g key={r.key}>
                  <HandText x={X0} y={y - 4} anchor="start" size={TEXT_SIZES.label} color={on ? 'var(--fg)' : 'var(--muted)'}>
                    {r.label}
                  </HandText>
                  <HandText x={X0} y={y + 16} anchor="start" size={TEXT_SIZES.note} color="var(--muted)">
                    {r.denom}
                  </HandText>
                  {on && (
                    <>
                      <SketchBox cx={BAR_X + wc / 2} cy={y - 10} w={wc} h={18} r={6} seed={seedOf(`fc${i}`)} stroke="var(--muted)" fill="var(--muted)" />
                      <HandText x={BAR_X + wc + 8} y={y - 10} anchor="start" size={TEXT_SIZES.note} color="var(--muted)" mono>
                        {String(r.c)}
                      </HandText>
                      <SketchBox cx={BAR_X + wt / 2} cy={y + 14} w={wt} h={18} r={6} seed={seedOf(`ft${i}`)} stroke="var(--accent)" fill="var(--accent)" strokeWidth={active ? 2.2 : 1.4} />
                      <HandText x={BAR_X + wt + 8} y={y + 14} anchor="start" size={TEXT_SIZES.note} color={active ? 'var(--accent)' : 'var(--muted)'} mono>
                        {String(r.t)}
                      </HandText>
                    </>
                  )}
                </g>
              );
            })}
            {s.rows >= 2 && (
              <HandText x={690} y={Y0 + 1 * PITCH + 2} anchor="end" size={TEXT_SIZES.note} color="var(--ok)" mono>
                +20%
              </HandText>
            )}
            {s.rows >= 3 && (
              <HandText x={690} y={Y0 + 2 * PITCH + 2} anchor="end" size={TEXT_SIZES.note} color="var(--bad)" mono>
                rate x3
              </HandText>
            )}
            {s.rows >= 4 && (
              <HandText x={690} y={Y0 + 3 * PITCH + 2} anchor="end" size={TEXT_SIZES.note} color="var(--bad)" mono>
                -6.7%
              </HandText>
            )}
            {s.verdict && (
              <HandText x={360} y={308} size={TEXT_SIZES.label} color="var(--bad)">
                More chats closed, fewer problems solved: do not ship
              </HandText>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
