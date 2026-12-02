import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';
import { TONE, type Tone } from '../FlowDiagram';

/**
 * Three ways to put a new version on 10 servers, side by side, one step at a time.
 * Cell letters: o old version, n new version, b new version that has a bug, i idle (not serving traffic).
 */

interface Step {
  caption: string;
  roll: string;
  rollNote: string;
  rollTone: Tone;
  blue: string;
  green: string;
  live: 'blue' | 'green';
  bgNote: string;
  bgTone: Tone;
  can: string;
  canNote: string;
  canTone: Tone;
}

const steps: Step[] = [
  {
    caption:
      'Ten servers run version 1, in three separate pictures. In the rolling picture and the canary picture, every server serves users. In the blue-green picture there are two full fleets. Blue serves users. Green is empty.',
    roll: 'oooooooooo',
    rollNote: 'all old',
    rollTone: 'muted',
    blue: 'oooooooooo',
    green: 'iiiiiiiiii',
    live: 'blue',
    bgNote: 'blue is live',
    bgTone: 'muted',
    can: 'oooooooooo',
    canNote: 'all old',
    canTone: 'muted',
  },
  {
    caption:
      'The deploy starts. Rolling replaces two servers. Blue-green builds version 2 on the whole green fleet, but green gets no users yet. Canary puts version 2 on just one server, so only a small share of requests reach it.',
    roll: 'nnoooooooo',
    rollNote: '2 of 10 are new',
    rollTone: 'accent',
    blue: 'oooooooooo',
    green: 'nnnnnnnnnn',
    live: 'blue',
    bgNote: 'green built, no users',
    bgTone: 'accent',
    can: 'nooooooooo',
    canNote: '1 new, watched',
    canTone: 'accent',
  },
  {
    caption:
      'Rolling keeps going. For a while old and new run side by side, so both must work with the same database. Blue-green tests green while nobody uses it. Canary waits, and compares the one new server with the nine old ones.',
    roll: 'nnnnnnoooo',
    rollNote: '6 new, 4 old together',
    rollTone: 'warn',
    blue: 'oooooooooo',
    green: 'nnnnnnnnnn',
    live: 'blue',
    bgNote: 'green is tested',
    bgTone: 'accent',
    can: 'nooooooooo',
    canNote: 'still 1 new, healthy',
    canTone: 'ok',
  },
  {
    caption:
      'Rolling finishes: all ten run version 2. Blue-green flips the router. All users move to green at one moment, and blue sits idle but ready. Canary looked healthy, so it widens to three servers.',
    roll: 'nnnnnnnnnn',
    rollNote: 'all 10 new',
    rollTone: 'accent',
    blue: 'iiiiiiiiii',
    green: 'nnnnnnnnnn',
    live: 'green',
    bgNote: 'router flipped to green',
    bgTone: 'accent',
    can: 'nnnooooooo',
    canNote: '3 new, watched',
    canTone: 'accent',
  },
  {
    caption:
      'Now suppose version 2 has a bug. Rolling has already put it on every server, so every user is affected. Blue-green also sends all users to it. Canary shows the problem on its three servers only, and the alarm fires.',
    roll: 'bbbbbbbbbb',
    rollNote: 'every server is bad',
    rollTone: 'bad',
    blue: 'iiiiiiiiii',
    green: 'bbbbbbbbbb',
    live: 'green',
    bgNote: 'every user hits the bug',
    bgTone: 'bad',
    can: 'bbbooooooo',
    canNote: '3 bad, alarm fires',
    canTone: 'bad',
  },
  {
    caption:
      'Going back is where they differ. Rolling must roll again, server by server, so errors continue while it runs. Blue-green flips the router back to blue in one move. Canary sends its three servers back to version 1. Most users never saw the bug.',
    roll: 'ooooobbbbb',
    rollNote: 'rolling back, 5 still bad',
    rollTone: 'warn',
    blue: 'oooooooooo',
    green: 'iiiiiiiiii',
    live: 'blue',
    bgNote: 'flipped back, fixed',
    bgTone: 'ok',
    can: 'oooooooooo',
    canNote: 'back to all old',
    canTone: 'ok',
  },
];

const X0 = 120;
const PITCH = 38;
const CELL_W = 30;
const CELL_H = 26;

function Row({ y, cells, tag, bold }: { y: number; cells: string; tag: string; bold?: boolean }) {
  return (
    <>
      {cells.split('').map((c, k) => {
        const cx = X0 + k * PITCH;
        const idle = c === 'i';
        const stroke = c === 'n' ? 'var(--accent)' : c === 'b' ? 'var(--bad)' : idle ? 'var(--muted)' : 'var(--fg)';
        const fill = c === 'n' ? 'var(--accent)' : c === 'b' ? 'var(--bad)' : idle ? undefined : 'var(--surface)';
        return (
          <SketchBox
            key={`${tag}${k}`}
            cx={cx}
            cy={y}
            w={CELL_W}
            h={CELL_H}
            r={6}
            seed={seedOf(`${tag}${k}`)}
            stroke={stroke}
            fill={fill}
            dashed={idle}
            strokeWidth={bold ? 2.2 : 1.4}
          />
        );
      })}
    </>
  );
}

export default function ShipDeployStrategies() {
  return (
    <AnimFrame title="Rolling, blue-green and canary side by side" steps={steps} interval={4200}>
      {(_, st) => (
        <SketchSvg width={720} height={340} label="Ten servers shown three times, one picture per deploy strategy, changing step by step">
          <HandText x={24} y={22} size={TEXT_SIZES.heading} anchor="start">
            Rolling
          </HandText>
          <Row y={56} cells={st.roll} tag="r" />
          <HandText x={510} y={56} size={TEXT_SIZES.note} anchor="start" color={TONE[st.rollTone]}>
            {st.rollNote}
          </HandText>

          <HandText x={24} y={102} size={TEXT_SIZES.heading} anchor="start">
            Blue-green
          </HandText>
          <HandText x={90} y={136} size={TEXT_SIZES.note} anchor="end" color="var(--muted)">
            blue
          </HandText>
          <Row y={136} cells={st.blue} tag="bl" bold={st.live === 'blue'} />
          <HandText x={90} y={172} size={TEXT_SIZES.note} anchor="end" color="var(--muted)">
            green
          </HandText>
          <Row y={172} cells={st.green} tag="gr" bold={st.live === 'green'} />
          <HandText x={510} y={136} size={TEXT_SIZES.note} anchor="start" color={st.live === 'blue' ? 'var(--accent)' : 'var(--muted)'}>
            {st.live === 'blue' ? 'users here' : ''}
          </HandText>
          <HandText x={510} y={172} size={TEXT_SIZES.note} anchor="start" color={st.live === 'green' ? 'var(--accent)' : 'var(--muted)'}>
            {st.live === 'green' ? 'users here' : ''}
          </HandText>
          <HandText x={510} y={154} size={TEXT_SIZES.note} anchor="start" color={TONE[st.bgTone]}>
            {st.bgNote}
          </HandText>

          <HandText x={24} y={222} size={TEXT_SIZES.heading} anchor="start">
            Canary
          </HandText>
          <Row y={256} cells={st.can} tag="c" />
          <HandText x={510} y={256} size={TEXT_SIZES.note} anchor="start" color={TONE[st.canTone]}>
            {st.canNote}
          </HandText>

          <g>
            <SketchBox cx={60} cy={312} w={30} h={22} r={6} seed={seedOf('lg1')} stroke="var(--fg)" fill="var(--surface)" />
            <HandText x={82} y={312} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              version 1
            </HandText>
            <SketchBox cx={190} cy={312} w={30} h={22} r={6} seed={seedOf('lg2')} stroke="var(--accent)" fill="var(--accent)" />
            <HandText x={212} y={312} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              version 2
            </HandText>
            <SketchBox cx={320} cy={312} w={30} h={22} r={6} seed={seedOf('lg3')} stroke="var(--bad)" fill="var(--bad)" />
            <HandText x={342} y={312} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              version 2 with a bug
            </HandText>
            <SketchBox cx={500} cy={312} w={30} h={22} r={6} seed={seedOf('lg4')} stroke="var(--muted)" dashed />
            <HandText x={522} y={312} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              idle, no users
            </HandText>
          </g>
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
