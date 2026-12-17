import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

interface Step {
  caption: string;
  showA: boolean;
  showB: boolean;
  scores: boolean;
  entity: boolean;
  /** Fillers are removed before scoring. */
  normalized: boolean;
}

const REF = ['call', '555', '0142', 'about', 'order', '4471'];
const A = ['call', '555', '0124', 'about', 'order', '4471'];
const B = ['um', 'call', '555', '0142', 'uh', 'about', 'order', '4471', 'um'];
const FILLER = new Set(['um', 'uh']);

const STEP_X = 72;
const X0 = 60;
const cellX = (n: number) => X0 + n * STEP_X;

const steps: Step[] = [
  {
    caption:
      'What the caller said, as a person typed it. This is the reference: the answer key for one short turn. It has six words, and two of them carry the booking: a phone number and an order id. The numbers on this picture are illustrative.',
    showA: false,
    showB: false,
    scores: false,
    entity: false,
    normalized: false,
  },
  {
    caption:
      'Reply A is what one transcriber heard. One digit pair is swapped, so one word is wrong. Every other word is right. The agent will now phone the wrong number.',
    showA: true,
    showB: false,
    scores: false,
    entity: false,
    normalized: false,
  },
  {
    caption:
      'Reply B is what another transcriber heard. Every important word is right. It also wrote down three filler sounds that the reference does not have. Each extra word counts as an error in the score.',
    showA: true,
    showB: true,
    scores: false,
    entity: false,
    normalized: false,
  },
  {
    caption:
      'Score both with word error rate. The reply with one wrong digit pair gets the lower, better score. The reply with the right number gets the higher, worse score. Ranked by this one number, the wrong transcriber wins.',
    showA: true,
    showB: true,
    scores: true,
    entity: false,
    normalized: false,
  },
  {
    caption:
      'Add a second check that looks only at the entities: the phone number and the order id. Reply A fails it on the phone number. Reply B passes. Now the check agrees with what the booking needs.',
    showA: true,
    showB: true,
    scores: true,
    entity: true,
    normalized: false,
  },
  {
    caption:
      'Normalize the text before scoring: drop filler sounds on both sides. Reply B now scores a perfect zero. Reply A keeps its error, because a wrong number is a real error. Normalizing removes unfair penalties. It never hides a real mistake.',
    showA: true,
    showB: true,
    scores: true,
    entity: true,
    normalized: true,
  },
];

function Word({ x, y, text, tone, dashed }: { x: number; y: number; text: string; tone: string; dashed?: boolean }) {
  return (
    <g>
      <SketchBox cx={x} cy={y} w={64} h={34} r={6} seed={seedOf(`we-${text}-${x}-${y}`)} stroke={tone} fill={tone === 'var(--muted)' ? undefined : tone} dashed={dashed} />
      <HandText x={x} y={y} size={TEXT_SIZES.label} mono color={dashed ? 'var(--muted)' : 'var(--fg)'}>
        {text}
      </HandText>
    </g>
  );
}

export default function Ai12VoiceWerEntity() {
  return (
    <AnimFrame title="A lower word error rate can hide a wrong phone number" steps={steps} interval={7000}>
      {(i, s) => {
        const bPct = s.normalized ? 0 : 50;
        return (
          <SketchSvg width={720} height={410} label={`Two transcripts of one phone call scored by word error rate and by an entity check. Step ${i + 1} of ${steps.length}.`}>
            <HandText x={24} y={26} anchor="start" size={TEXT_SIZES.heading} color="var(--fg)">
              Reference: what the caller said
            </HandText>
            {REF.map((w, n) => (
              <Word key={`r${n}`} x={cellX(n)} y={62} text={w} tone="var(--muted)" />
            ))}

            {s.showA && (
              <>
                <HandText x={24} y={108} anchor="start" size={TEXT_SIZES.heading} color="var(--fg)">
                  Reply A: one wrong word
                </HandText>
                {A.map((w, n) => (
                  <Word key={`a${n}`} x={cellX(n)} y={146} text={w} tone={w !== REF[n] ? 'var(--bad)' : 'var(--muted)'} />
                ))}
              </>
            )}

            {s.showB && (
              <>
                <HandText x={24} y={192} anchor="start" size={TEXT_SIZES.heading} color="var(--fg)">
                  Reply B: three extra words
                </HandText>
                {B.map((w, n) => {
                  const filler = FILLER.has(w);
                  return <Word key={`b${n}`} x={cellX(n)} y={230} text={w} tone={filler ? 'var(--warn)' : 'var(--muted)'} dashed={filler && s.normalized} />;
                })}
              </>
            )}

            {s.scores && (
              <>
                <HandText x={100} y={284} anchor="start" size={TEXT_SIZES.note} color="var(--muted)">
                  Word error rate
                </HandText>
                {[
                  { name: 'Reply A', y: 322, pct: 17, label: 'about 17%', tone: 'var(--bad)' },
                  { name: 'Reply B', y: 366, pct: bPct, label: `${bPct}%`, tone: 'var(--warn)' },
                ].map((r) => (
                  <g key={r.name}>
                    <HandText x={24} y={r.y} anchor="start" size={TEXT_SIZES.label} color="var(--fg)">
                      {r.name}
                    </HandText>
                    {r.pct > 0 && <SketchBox cx={100 + (r.pct * 2) / 2} cy={r.y} w={r.pct * 2} h={22} r={6} seed={seedOf(`we-bar-${r.name}-${r.pct}`)} stroke={r.tone} fill={r.tone} />}
                    <HandText x={212} y={r.y} anchor="start" size={TEXT_SIZES.note} mono color="var(--fg)">
                      {r.label}
                    </HandText>
                  </g>
                ))}
              </>
            )}

            {s.entity && (
              <>
                <HandText x={370} y={284} anchor="start" size={TEXT_SIZES.note} color="var(--muted)">
                  Entity check
                </HandText>
                {[
                  { y: 322, phone: false, verdict: 'fails' },
                  { y: 366, phone: true, verdict: 'passes' },
                ].map((r) => (
                  <g key={r.y}>
                    <SketchBox cx={425} cy={r.y} w={110} h={30} r={6} seed={seedOf(`we-ph-${r.y}`)} stroke={r.phone ? 'var(--ok)' : 'var(--bad)'} fill={r.phone ? 'var(--ok)' : 'var(--bad)'} />
                    <HandText x={425} y={r.y} size={TEXT_SIZES.note}>
                      {r.phone ? 'phone right' : 'phone wrong'}
                    </HandText>
                    <SketchBox cx={550} cy={r.y} w={110} h={30} r={6} seed={seedOf(`we-or-${r.y}`)} stroke="var(--ok)" fill="var(--ok)" />
                    <HandText x={550} y={r.y} size={TEXT_SIZES.note}>
                      order right
                    </HandText>
                    <HandText x={696} y={r.y} anchor="end" size={TEXT_SIZES.label} color={r.phone ? 'var(--ok)' : 'var(--bad)'}>
                      {r.verdict}
                    </HandText>
                  </g>
                ))}
              </>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
