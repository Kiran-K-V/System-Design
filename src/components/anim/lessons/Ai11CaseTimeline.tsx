import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchEllipse, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

/** The helpdesk product from baseline to retrain. Each stage names its lesson and the artifact it hands on. */

interface Stage {
  short: string;
  title: string;
  tag: string;
  lines: [string, string];
  handoff: string;
  /** Indexes of artifacts this stage reads. */
  uses: number[];
  caption: string;
}

const ARTIFACTS = ['traces', 'golden sets', 'adapter v1', 'adapter v2', 'adapter v3', 'release r1', 'adapter v4'];

const STAGES: Stage[] = [
  {
    short: 'Baseline',
    title: 'Baseline: hosted model, long prompt',
    tag: 'A11.1 When to Fine-tune',
    lines: ['Run the hosted model. Fix the prompt, try retrieval, price caching.', 'Name what remains: style drift, prompt cost, wait time.'],
    handoff: 'Hands off: traces, with a release id on each',
    uses: [],
    caption: 'The team starts with the hosted model and climbs the cheap rungs first. Only the failures that survive them justify training. Every call is logged as a trace, and the traces feed every later stage.',
  },
  {
    short: 'Bar',
    title: 'Bar: freeze the test first',
    tag: 'A11.5 Distillation and Data',
    lines: ['Cut golden and guard sets from the newest traces, by cluster.', 'Run the hosted model on them. That run is the baseline report.'],
    handoff: 'Hands off: golden sets and a baseline report',
    uses: [0],
    caption: 'The test is cut before any row trains. Cutting by cluster and by time keeps near-twins apart. The baseline report is the number every later adapter must meet.',
  },
  {
    short: 'SFT',
    title: 'SFT: one adapter per task',
    tag: 'A11.2 SFT and LoRA',
    lines: ['Rows: sent without edit, scrubbed, policy-filtered, split by cluster.', 'Train a LoRA adapter for routing and one for drafts. Run the gate.'],
    handoff: 'Hands off: dataset v1 and adapter v1',
    uses: [0, 1],
    caption: 'Supervised fine-tuning teaches the output shape and the house voice. It reads the traces as data and the golden sets as the exam. If SFT clears the bar for a task, that task stops here.',
  },
  {
    short: 'Per signal',
    title: 'Per signal: routing and drafts split',
    tag: 'A11.4 RFT and A11.3 DPO',
    lines: ['Routing: reinforcement fine-tuning with a code grader, where SFT falls short.', 'Drafts: DPO on (draft, edit) pairs, with fact edits removed.'],
    handoff: 'Hands off: adapter v2 for each task',
    uses: [1, 2],
    caption: 'The two tasks split because their signals differ. Routing has a label a program can check. Drafts have agent edits that only a person can judge. Both start from adapter v1 and meet the same golden sets.',
  },
  {
    short: 'Distill',
    title: 'Distill: fill the rare slices',
    tag: 'A11.5 Distillation and Data',
    lines: ['The hosted model is the teacher for rare intents. Checks keep good rows.', 'Teacher terms checked first. Each rare slice gets its own test.'],
    handoff: 'Hands off: adapter v3, with rare intents covered',
    uses: [0, 1, 3],
    caption: 'Rare intents have too few real rows. A stronger model supplies labels and drafts, and checks keep only the good ones. The golden sets show whether the thin slices improved.',
  },
  {
    short: 'Launch',
    title: 'Launch: gate, shadow, canary',
    tag: 'A11.2 and A9.3 Versioning',
    lines: ['Manifest: adapters, base checkpoint hash, index and policy version.', 'Shadow, then a small share. Rollback goes to the hosted path.'],
    handoff: 'Hands off: release r1, with its id on every trace',
    uses: [1, 4],
    caption: 'Both adapters ship on one base. The release is a manifest, and its id goes on every trace. The golden-set report gates the move to live traffic. The hosted path stays wired in for rollback.',
  },
  {
    short: 'Retrain',
    title: 'Retrain: a trigger, not a calendar',
    tag: 'A11.5 and A8.9 Flywheel',
    lines: ['Triggers: policy change, accept-rate drop, new rare intent, new base.', 'New traces make dataset v2. The new adapter meets the same gate.'],
    handoff: 'Hands off: adapter v4, same gate, same rollback',
    uses: [0, 1, 5],
    caption: 'Live traces from release r1 become the next dataset. The golden sets and the gate do not change, so adapter v4 is judged by the same exam as adapter v1.',
  },
];

const steps = STAGES.map((s) => ({ caption: s.caption }));
const X = (i: number) => 70 + i * 96;

export function TimelineSvg({ i }: { i: number }) {
  const st = STAGES[i];
  return (
    <SketchSvg width={720} height={360} label="Seven stages of the helpdesk fine-tune, each with its lesson, the artifacts it reads, and the artifact it hands on">
      <SketchArrow points={[[X(0) + 16, 40], [X(6) - 16, 40]]} head="none" seed={seedOf('tl-axis')} stroke="var(--muted)" />
      {STAGES.map((s, j) => {
        const tone = j < i ? 'var(--ok)' : j === i ? 'var(--accent)' : 'var(--muted)';
        return (
          <g key={s.short}>
            <SketchEllipse cx={X(j)} cy={40} w={26} h={26} seed={seedOf(`tl-d${j}`)} stroke={tone} fill={j <= i ? tone : 'var(--bg)'} strokeWidth={j === i ? 2.2 : 1.4} />
            <HandText x={X(j)} y={72} size={TEXT_SIZES.note} color={j === i ? 'var(--fg)' : 'var(--muted)'}>
              {s.short}
            </HandText>
          </g>
        );
      })}
      <SketchBox cx={360} cy={170} w={672} h={130} r={8} seed={seedOf(`tl-panel${i}`)} stroke="var(--accent)" strokeWidth={1.4} />
      <HandText x={40} y={118} anchor="start" size={TEXT_SIZES.heading}>
        {st.title}
      </HandText>
      <SketchBox cx={562} cy={118} w={246} h={30} r={6} seed={seedOf(`tl-tag${i}`)} stroke="var(--muted)" />
      <HandText x={562} y={118} size={TEXT_SIZES.note}>
        {st.tag}
      </HandText>
      <HandText x={40} y={152} anchor="start" size={TEXT_SIZES.label}>
        {st.lines[0]}
      </HandText>
      <HandText x={40} y={178} anchor="start" size={TEXT_SIZES.label}>
        {st.lines[1]}
      </HandText>
      <HandText x={40} y={212} anchor="start" size={TEXT_SIZES.label} color="var(--accent)">
        {st.handoff}
      </HandText>
      <HandText x={24} y={266} anchor="start" size={TEXT_SIZES.note} color="var(--muted)">
        What the team has made. Outlined: read by this stage. Filled: made by this stage.
      </HandText>
      {ARTIFACTS.map((a, j) => {
        const made = j <= i;
        const input = st.uses.includes(j);
        const output = j === i;
        const tone = output ? 'var(--ok)' : input ? 'var(--accent)' : made ? 'var(--fg)' : 'var(--muted)';
        return (
          <g key={a}>
            <SketchBox cx={X(j)} cy={312} w={88} h={40} r={6} seed={seedOf(`tl-c${j}`)} stroke={tone} fill={output ? 'var(--ok)' : undefined} dashed={!made} strokeWidth={input || output ? 2.2 : 1.4} />
            <HandText x={X(j)} y={312} size={TEXT_SIZES.note} color={made ? 'var(--fg)' : 'var(--muted)'}>
              {a}
            </HandText>
          </g>
        );
      })}
    </SketchSvg>
  );
}

export default function Ai11CaseTimeline() {
  return (
    <AnimFrame title="From baseline to retrain, one stage at a time" steps={steps} interval={6500}>
      {(i) => <TimelineSvg i={i} />}
    </AnimFrame>
  );
}
