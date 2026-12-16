import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, STROKE, TEXT_SIZES, seedOf } from '../sketch';

/** One wave of AI history. `neck` is the index into NECKS: what limited builders in that wave. */
const ERAS = [
  { label: 'Rules', year: '1956', neck: 0 },
  { label: 'Experts', year: '1980s', neck: 0 },
  { label: 'Data', year: '1990s', neck: 1 },
  { label: 'Deep nets', year: '2012', neck: 2 },
  { label: 'Attention', year: '2017', neck: 2 },
  { label: 'Scale', year: '2020', neck: 2 },
  { label: 'Chat', year: '2022', neck: 3 },
  { label: 'Agents', year: '2023+', neck: 4 },
] as const;

const NECKS = ['Writing\nrules', 'Labeled\ndata', 'Compute', 'Context', 'Reliability'];

/** Funding drops. `after` is the era the drop follows; it shows once the next era is reached. */
const WINTERS = [{ after: 0 }, { after: 1 }];

const ERA_W = 78;
const ERA_STEP = 84;
const eraX = (i: number) => 63 + i * ERA_STEP;
const ERA_Y = 72;

const NECK_W = 104;
const NECK_STEP = 136;
const neckX = (i: number) => 88 + i * NECK_STEP;
const NECK_Y = 250;

const steps = [
  {
    caption:
      '1956. Researchers meet at Dartmouth College for a workshop on "artificial intelligence", a name their proposal coined the year before. Their plan is to write the rules of thinking by hand, as code. Programs solve logic puzzles and simple games. The hard part is that a person must write every rule.',
    note: 'Builder job: write each rule by hand.',
  },
  {
    caption:
      '1980s. Expert systems. A company interviews its experts and turns what they know into thousands of if-then rules. Some systems save real money. But each new case needs new rules, and old rules start to conflict. Funding had already dropped once in the 1970s, when early promises outran results. People call such a drop an "AI winter".',
    note: 'Builder job: keep thousands of rules from breaking each other.',
  },
  {
    caption:
      '1990s and 2000s. Learn from data. Engineers stop writing rules. They show the program many labeled examples, and it finds the pattern itself. Spam filters and product recommendations work this way. A second winter hit expert systems from the late 1980s into the early 1990s. The new limit is data: someone must collect and label the examples.',
    note: 'Builder job: collect labels and choose which features to feed in.',
  },
  {
    caption:
      '2012. Deep learning. A neural network with many layers, trained on graphics chips, wins a major image test by a wide margin. The network finds its own features in raw pixels, so people no longer pick them. The limit moves to compute: bigger networks need more chips.',
    note: 'Builder job: get enough chips and data to train a big network.',
  },
  {
    caption:
      '2017. The Transformer. A new network design lets each word in a text look at every other word at once. This is called attention. It trains in parallel on many chips, so models can grow far larger. Almost every large language model today uses this design.',
    note: 'Builder job: same limit, but now more chips buy a better model.',
  },
  {
    caption:
      '2018 to 2020. Scale up. Teams train one large model on a big share of the public web, then reuse it for many jobs. Research finds a steady pattern: more data, more parameters and more compute give a better model, in a way you can predict. A big model can do a new task from a few examples in the prompt.',
    note: 'Builder job: rent the model instead of training your own.',
  },
  {
    caption:
      '2022. Chat models. Training with feedback from people teaches a model to follow instructions. ChatGPT launches in November 2022, and anyone can use a model by typing. The model is now a service you call. The limit moves to context: the model does not know private data, so the right facts must go into the prompt.',
    note: 'Builder job: put the right facts and instructions in the prompt.',
  },
  {
    caption:
      '2023 onward. Tools and agents. Models look up documents and act through tools: call an API, run code, edit files. Reasoning models think in steps before they answer. A model now takes many steps on its own, so the limit moves to reliability: one wrong step can spoil the whole task.',
    note: 'Builder job: measure, check and limit what the model does.',
  },
  {
    caption:
      'The pattern. Each wave moved the bottleneck: rules, then data, then compute, then context, then reliability. The old limits did not vanish. They became cheaper to deal with. This track spends most of its time on the last three: compute as cost and latency, context as prompts and retrieval, reliability as evals and guardrails.',
    note: 'The bottleneck moves. The design work follows it.',
  },
];

const LAST = steps.length - 1;

function tone(state: 'past' | 'now' | 'future') {
  if (state === 'now') return { stroke: 'var(--accent)', fill: 'var(--accent)', strokeWidth: STROKE.emphasis, text: 'var(--fg)' };
  if (state === 'past') return { stroke: 'var(--fg)', fill: 'var(--node)', strokeWidth: STROKE.normal, text: 'var(--fg)' };
  return { stroke: 'var(--muted)', fill: undefined, strokeWidth: STROKE.normal, text: 'var(--muted)', dashed: true };
}

export default function Ai0HistoryWaves() {
  return (
    <AnimFrame title="How the bottleneck moved, wave by wave" steps={steps} interval={4200}>
      {(i, s) => {
        const summary = i === LAST;
        const era = summary ? -1 : i;
        const neckNow = summary ? 4 : ERAS[i].neck;
        const eraState = (k: number) => (summary || k < era ? 'past' : k === era ? 'now' : 'future');
        const neckState = (k: number) => (k < neckNow ? 'past' : k === neckNow ? 'now' : 'future');
        return (
          <SketchSvg width={720} height={336} label="Timeline of AI waves and the bottleneck each one faced">
            {ERAS.map((e, k) => {
              const t = tone(eraState(k));
              return (
                <g key={e.label}>
                  <SketchBox cx={eraX(k)} cy={ERA_Y} w={ERA_W} h={44} r={8} seed={seedOf(`era-${k}`)} stroke={t.stroke} fill={t.fill} strokeWidth={t.strokeWidth} dashed={t.dashed} />
                  <HandText x={eraX(k)} y={ERA_Y} size={TEXT_SIZES.label} color={t.text}>
                    {e.label}
                  </HandText>
                  <HandText x={eraX(k)} y={ERA_Y + 50} size={TEXT_SIZES.note} mono color={eraState(k) === 'future' ? 'var(--muted)' : 'var(--fg)'}>
                    {e.year}
                  </HandText>
                </g>
              );
            })}
            <SketchArrow points={[[24, ERA_Y + 34], [700, ERA_Y + 34]]} seed={seedOf('axis')} stroke="var(--muted)" />
            {WINTERS.map((w) =>
              summary || era > w.after ? (
                <HandText key={w.after} x={eraX(w.after) + ERA_STEP / 2} y={ERA_Y + 76} size={TEXT_SIZES.note} color="var(--bad)">
                  winter
                </HandText>
              ) : null,
            )}

            <HandText x={24} y={NECK_Y - 54} size={TEXT_SIZES.heading} anchor="start">
              What held builders back
            </HandText>
            {NECKS.map((n, k) => {
              const t = tone(neckState(k));
              return (
                <g key={n}>
                  <SketchBox cx={neckX(k)} cy={NECK_Y} w={NECK_W} h={60} r={8} seed={seedOf(`neck-${k}`)} stroke={t.stroke} fill={t.fill} strokeWidth={t.strokeWidth} dashed={t.dashed} />
                  <HandText x={neckX(k)} y={NECK_Y} size={TEXT_SIZES.label} color={t.text}>
                    {n}
                  </HandText>
                  {k < NECKS.length - 1 && (
                    <SketchArrow
                      points={[[neckX(k) + NECK_W / 2 + 6, NECK_Y], [neckX(k + 1) - NECK_W / 2 - 6, NECK_Y]]}
                      seed={seedOf(`neck-arrow-${k}`)}
                      stroke={k < neckNow ? 'var(--fg)' : 'var(--muted)'}
                      dashed={k >= neckNow}
                    />
                  )}
                </g>
              );
            })}
            <HandText x={360} y={NECK_Y + 62} size={TEXT_SIZES.note} color="var(--muted)">
              {s.note}
            </HandText>
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
