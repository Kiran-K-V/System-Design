import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, STROKE, TEXT_SIZES, seedOf } from '../sketch';

/**
 * Mutation testing on a three-line refund function. The code is changed on purpose, one line per step.
 * Two test suites run against each change: a weak one that checks mocks, and a strong one that checks values.
 * The scene is a pure function of the step index. Counts are a toy example, not a measurement.
 */

type Result = { text: string; tone: 'ok' | 'bad' | 'muted'; stroke: string };

interface S {
  caption: string;
  head: string;
  /** Code lines as shown at this step. */
  code: [string, string, string, string];
  /** Index of the changed line, or -1. */
  changed: number;
  weak: Result;
  strong: Result;
  weakVerdict: string;
  strongVerdict: string;
  score: string;
}

const BASE: S['code'] = ['def refund(order, asked):', '  if asked > order.paid:', '    raise TooMuch()', '  gateway.refund(asked)'];
const mut = (i: number, line: string): S['code'] => BASE.map((l, k) => (k === i ? line : l)) as S['code'];

const GREEN = { text: 'all tests green', tone: 'ok' as const, stroke: 'var(--fg)' };
const SURVIVED = { text: 'all tests green', tone: 'bad' as const, stroke: 'var(--bad)' };
const KILLED = { text: 'one test red', tone: 'ok' as const, stroke: 'var(--ok)' };

const steps: S[] = [
  {
    head: 'Original code',
    code: BASE,
    changed: -1,
    weak: GREEN,
    strong: GREEN,
    weakVerdict: '',
    strongVerdict: '',
    score: 'Both suites pass on the real code. From the outside they look the same.',
    caption: 'Both test suites pass on the real code, so a green tick tells you nothing about which suite is better. Mutation testing asks a harder question: if the code were wrong, would this suite notice?',
  },
  {
    head: 'Mutant 1: send 0 instead of the amount',
    code: mut(3, '  gateway.refund(0)'),
    changed: 3,
    weak: SURVIVED,
    strong: KILLED,
    weakVerdict: 'Mutant survived',
    strongVerdict: 'Mutant killed',
    score: 'Mutants killed: weak suite 0 of 3, strong suite 1 of 3',
    caption: 'The tool changes the amount sent to the payment gateway to 0. The weak suite only checks that the gateway mock was called, and it still was, so it stays green. The strong suite checks the amount sent and goes red. A mutant that makes a test fail is "killed". One that does not is "survived".',
  },
  {
    head: 'Mutant 2: reject a full refund',
    code: mut(1, '  if asked >= order.paid:'),
    changed: 1,
    weak: SURVIVED,
    strong: KILLED,
    weakVerdict: 'Mutant survived',
    strongVerdict: 'Mutant killed',
    score: 'Mutants killed: weak suite 0 of 3, strong suite 2 of 3',
    caption: 'The tool changes "greater than" to "greater than or equal". Now a customer who asks for exactly what they paid is rejected. Only the strong suite has a test for that exact edge, so only it turns red.',
  },
  {
    head: 'Mutant 3: allow refunds above the amount paid',
    code: mut(2, '    pass'),
    changed: 2,
    weak: SURVIVED,
    strong: KILLED,
    weakVerdict: 'Mutant survived',
    strongVerdict: 'Mutant killed',
    score: 'Mutants killed: weak suite 0 of 3, strong suite 3 of 3',
    caption: 'The tool deletes the line that rejects an over-large refund. Money could now leave the business. The weak suite never asks for too much, so it cannot notice. The strong suite does, and it fails.',
  },
  {
    head: 'The survivors are your to-do list',
    code: BASE,
    changed: -1,
    weak: { text: '3 survivors listed', tone: 'bad', stroke: 'var(--bad)' },
    strong: { text: 'no survivors', tone: 'ok', stroke: 'var(--ok)' },
    weakVerdict: 'Every line ran, nothing checked',
    strongVerdict: 'Every change was noticed',
    score: 'Coverage would call both suites complete. Mutation score does not.',
    caption: 'The weak suite runs every line, so a coverage report calls it complete. Yet it killed none of the three changes. The list of survivors tells you exactly which checks to add: the amount sent, the edge, and the over-refund.',
  },
  {
    head: 'Add the missing checks and run again',
    code: BASE,
    changed: -1,
    weak: { text: 'now checks 3 values', tone: 'ok', stroke: 'var(--ok)' },
    strong: { text: 'no survivors', tone: 'ok', stroke: 'var(--ok)' },
    weakVerdict: 'All three mutants killed',
    strongVerdict: 'All three mutants killed',
    score: 'Mutants killed: both suites 3 of 3',
    caption: 'You write three assertions: the amount sent, the exact edge, and the rejected over-refund. The same three mutants now turn the weak suite red too. This works as a loop: change the code, watch the tests, and fix the tests that stayed quiet.',
  },
];

const toneColor = (t: Result['tone']) => (t === 'ok' ? 'var(--ok)' : t === 'bad' ? 'var(--bad)' : 'var(--muted)');

function Suite({ cy, name, lines, result, verdict }: { cy: number; name: string; lines: [string, string]; result: Result; verdict: string }) {
  return (
    <g>
      <SketchBox cx={555} cy={cy} w={250} h={96} r={8} seed={seedOf(`suite-${name}`)} stroke={result.stroke} strokeWidth={result.stroke === 'var(--fg)' ? STROKE.normal : STROKE.emphasis} />
      <HandText x={555} y={cy - 28} size={TEXT_SIZES.heading}>
        {name}
      </HandText>
      <HandText x={555} y={cy - 6} size={TEXT_SIZES.note} color="var(--muted)">
        {lines[0]}
      </HandText>
      <HandText x={555} y={cy + 10} size={TEXT_SIZES.note} color="var(--muted)">
        {lines[1]}
      </HandText>
      <HandText x={555} y={cy + 32} size={TEXT_SIZES.label} color={toneColor(result.tone)}>
        {result.text}
      </HandText>
      <HandText x={555} y={cy + 68} size={TEXT_SIZES.label} color={toneColor(result.tone)}>
        {verdict}
      </HandText>
    </g>
  );
}

export default function Ai13MutationKill() {
  return (
    <AnimFrame title="Mutation testing: change the code, watch the tests" steps={steps} interval={4200}>
      {(_, s) => (
        <SketchSvg width={720} height={420} label="A refund function is changed one line at a time. A weak test suite stays green. A strong test suite turns red.">
          <HandText x={24} y={24} size={TEXT_SIZES.label} anchor="start" color={s.changed >= 0 ? 'var(--accent)' : 'var(--muted)'}>
            {s.head}
          </HandText>

          <SketchBox cx={170} cy={200} w={300} h={150} r={8} seed={seedOf('code-panel')} stroke={s.changed >= 0 ? 'var(--accent)' : 'var(--fg)'} strokeWidth={s.changed >= 0 ? STROKE.emphasis : STROKE.normal} />
          {s.code.map((line, i) => (
            <HandText key={i} x={36 + (line.length - line.trimStart().length) * 8} y={152 + i * 32} size={TEXT_SIZES.note} mono anchor="start" color={i === s.changed ? 'var(--accent)' : 'var(--fg)'}>
              {line.trimStart()}
            </HandText>
          ))}
          <HandText x={170} y={292} size={TEXT_SIZES.note} color="var(--muted)">
            Code under test
          </HandText>

          <SketchArrow points={[[326, 170], [426, 132]]} seed={seedOf('arrow-weak')} stroke="var(--muted)" />
          <SketchArrow points={[[326, 230], [426, 278]]} seed={seedOf('arrow-strong')} stroke="var(--muted)" />

          <Suite cy={118} name="Weak suite" lines={['asserts a mock was called', 'asserts the result is not None']} result={s.weak} verdict={s.weakVerdict} />
          <Suite cy={278} name="Strong suite" lines={['asserts the amount sent', 'asserts the edge and the rejection']} result={s.strong} verdict={s.strongVerdict} />

          <HandText x={360} y={396} size={TEXT_SIZES.label} color="var(--muted)">
            {s.score}
          </HandText>
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
