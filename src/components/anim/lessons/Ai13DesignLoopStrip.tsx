import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type Verdict = 'draft' | 'check' | 'decide';

interface Stage {
  name: string;
  verdict: Verdict;
  ai: string;
  you: string;
}

const STAGES: Stage[] = [
  {
    name: 'Require-\nments',
    verdict: 'check',
    ai: 'List questions for the product\nowner. Suggest edge cases.',
    you: 'Choose what is in scope. Take\nevery number from your own data.',
  },
  {
    name: 'Core\nentities',
    verdict: 'draft',
    ai: 'Draft the nouns and their\nfields. Spot a missing one.',
    you: 'Skim the list. A wrong noun is\neasy to see and cheap to fix.',
  },
  {
    name: 'API',
    verdict: 'check',
    ai: 'Write a first draft of the\nendpoints and fields.',
    you: 'Check retries, errors and paging.\nThe API is a promise to callers.',
  },
  {
    name: 'Data\nflow',
    verdict: 'draft',
    ai: 'Lay out the stages of a pipeline\nand what each one hands on.',
    you: 'Check the order makes sense.\nLow risk and quick to read.',
  },
  {
    name: 'High-level\ndesign',
    verdict: 'check',
    ai: 'List two or three options with\ntheir pros and cons.',
    you: 'Check every limit in the vendor\ndocs. Then pick one option.',
  },
  {
    name: 'Deep\ndives',
    verdict: 'decide',
    ai: 'Attack your design. Ask what\nbreaks first, and why.',
    you: 'Judge each attack. Choose the\ntrade-off with what only you know.',
  },
];

const VERDICT_TONE: Record<Verdict, string> = { draft: 'var(--ok)', check: 'var(--warn)', decide: 'var(--bad)' };
const VERDICT_WORD: Record<Verdict, string> = { draft: 'AI drafts', check: 'you check', decide: 'you decide' };

interface Step {
  caption: string;
  /** -1 none active. 0..5 a stage. 6 the record. */
  active: number;
}

const steps: Step[] = [
  {
    active: -1,
    caption:
      'The six steps of the design method, in a row. For each one, ask who must be in charge when an AI assistant helps. There are three answers: the AI drafts it, the AI drafts and you check it, or you decide.',
  },
  {
    active: 0,
    caption:
      'Requirements. The assistant is good at asking questions you forgot. It cannot know your traffic or your deadline, so any number it writes here is a guess you must replace with your own data.',
  },
  {
    active: 1,
    caption:
      'Core entities. A first list of nouns is cheap for the AI and cheap to check. If it forgot "seat hold", you see the gap in seconds.',
  },
  {
    active: 2,
    caption:
      'The API. A draft saves time, but a caller will build on this promise. Check that a retry is safe and that every error has a clear meaning.',
  },
  {
    active: 3,
    caption:
      'Data flow. The assistant lays out a pipeline well, and a wrong order is easy to spot. Few places for an invented fact to hide.',
  },
  {
    active: 4,
    caption:
      'High-level design. The assistant lists options fast. But it may state a vendor limit with full confidence and be wrong. Every limit needs a source you opened yourself.',
  },
  {
    active: 5,
    caption:
      'Deep dives. Use the AI as a critic here, not as the author. It can attack the design. It cannot know your budget, your outages, or your team, so you judge each attack and you decide.',
  },
  {
    active: 6,
    caption:
      'Close the loop. Write each decision in a short record, with the source for every number. The assistant can draft the record. A named person signs it.',
  },
];

const BW = 100;
const GAP = 12;
const X0 = 30;
const BY = 52;

export default function Ai13DesignLoopStrip() {
  return (
    <AnimFrame title="Six design steps: who is in charge?" steps={steps} interval={6000}>
      {(_, s) => {
        const stage = s.active >= 0 && s.active <= 5 ? STAGES[s.active] : null;
        return (
          <SketchSvg
            width={720}
            height={240}
            label="Six design-method steps in a row. Each is marked: the AI drafts, you check, or you decide. Below, what the AI can do and what you must do for the active step."
          >
            {STAGES.map((st, i) => {
              const cx = X0 + BW / 2 + i * (BW + GAP);
              const revealed = s.active >= i || s.active === 6;
              const active = s.active === i;
              const tone = VERDICT_TONE[st.verdict];
              return (
                <g key={st.name}>
                  <SketchBox
                    cx={cx}
                    cy={BY}
                    w={BW}
                    h={60}
                    r={8}
                    seed={seedOf(`dl${i}`)}
                    stroke={active ? 'var(--accent)' : revealed ? tone : 'var(--muted)'}
                    fill={revealed ? tone : undefined}
                    strokeWidth={active ? 2.2 : 1.4}
                    dashed={!revealed}
                  />
                  <HandText x={cx} y={BY} size={TEXT_SIZES.label} color="var(--fg)">
                    {st.name}
                  </HandText>
                  {revealed && (
                    <HandText x={cx} y={BY + 46} size={TEXT_SIZES.note} color={tone}>
                      {VERDICT_WORD[st.verdict]}
                    </HandText>
                  )}
                  {i < STAGES.length - 1 && (
                    <SketchArrow
                      points={[[cx + BW / 2 + 1, BY], [cx + BW / 2 + GAP - 1, BY]]}
                      seed={seedOf(`dla${i}`)}
                      stroke="var(--muted)"
                      head="none"
                    />
                  )}
                </g>
              );
            })}

            {s.active === -1 && (
              <g>
                <HandText x={24} y={130} anchor="start" size={TEXT_SIZES.label} color="var(--ok)">
                  AI drafts: a wrong draft is easy to see and cheap to fix.
                </HandText>
                <HandText x={24} y={162} anchor="start" size={TEXT_SIZES.label} color="var(--warn)">
                  you check: the draft helps, but a wrong detail can hide in it.
                </HandText>
                <HandText x={24} y={194} anchor="start" size={TEXT_SIZES.label} color="var(--bad)">
                  you decide: the answer depends on what only your team knows.
                </HandText>
              </g>
            )}

            {stage && (
              <g>
                <HandText x={24} y={128} anchor="start" size={TEXT_SIZES.heading} color="var(--accent)">
                  The AI can
                </HandText>
                <HandText x={24} y={170} anchor="start" size={TEXT_SIZES.label} color="var(--fg)">
                  {stage.ai}
                </HandText>
                <HandText x={380} y={128} anchor="start" size={TEXT_SIZES.heading} color={VERDICT_TONE[stage.verdict]}>
                  You must
                </HandText>
                <HandText x={380} y={170} anchor="start" size={TEXT_SIZES.label} color="var(--fg)">
                  {stage.you}
                </HandText>
              </g>
            )}

            {s.active === 6 && (
              <g>
                <SketchBox cx={360} cy={160} w={640} h={90} r={8} seed={seedOf('dlrec')} stroke="var(--accent)" strokeWidth={2.2} />
                <HandText x={360} y={130} size={TEXT_SIZES.heading} color="var(--accent)">
                  Decision record
                </HandText>
                <HandText x={360} y={166} size={TEXT_SIZES.label} color="var(--fg)">
                  {'What we chose. Why. What it costs us.'}
                </HandText>
                <HandText x={360} y={192} size={TEXT_SIZES.label} color="var(--muted)">
                  {'Every number has a source. A named person signs.'}
                </HandText>
              </g>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
