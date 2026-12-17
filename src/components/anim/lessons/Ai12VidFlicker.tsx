import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

const COLS = 15;
const ROWS = 8;
const FLICKER = 37;
const SAMPLED = Array.from({ length: ROWS }, (_, r) => r * COLS);
const X0 = 150;
const PITCH = 36;
const Y0 = 36;
const ROW_H = 30;

type Mode = 'plain' | 'sampled' | 'flicker' | 'full' | 'both';

interface Step {
  caption: string;
  mode: Mode;
  /** Left and right result boxes at the bottom. */
  judge?: { text: string; tone: string };
  check?: { text: string; tone: string };
}

const steps: Step[] = [
  {
    caption:
      'A clip of 5 seconds at 24 frames per second holds 120 frames. A frame is one still picture. Each row here is 15 frames, and the labels at left give frame numbers. These numbers are illustrative. A flicker is a short jump in brightness or color between neighbor frames.',
    mode: 'plain',
  },
  {
    caption:
      'A judge model cannot take all 120 frames, so the pipeline sends it a sample. Here it sends 8 frames, one every 15 frames: frames 0, 15, 30 and on up to 105. The sample count is illustrative.',
    mode: 'sampled',
    judge: { text: 'Judge gets 8 frames', tone: 'var(--accent)' },
  },
  {
    caption:
      'The generator makes a one-frame brightness dip at frame 37. A viewer sees it as a blink. The dip sits between two sampled frames, so no sampled frame holds it.',
    mode: 'flicker',
    judge: { text: 'Judge gets 8 frames', tone: 'var(--accent)' },
  },
  {
    caption:
      'The judge sees eight normal frames and reports no flicker. It is not wrong about what it saw. It never saw frame 37, and it cannot see motion between the frames it got. A clip that is bad in a way the judge cannot see passes.',
    mode: 'flicker',
    judge: { text: 'Verdict: no flicker', tone: 'var(--warn)' },
  },
  {
    caption:
      'A frame-difference check reads every frame and measures how much each frame differs from its neighbor. This is cheap code, with no model. Two big jumps stand out: from frame 36 to 37, and from 37 to 38.',
    mode: 'full',
    check: { text: 'Two big jumps found', tone: 'var(--bad)' },
  },
  {
    caption:
      'Use both. The judge reads meaning on its sample: does the clip match the prompt, are the faces right. The frame check covers every frame for jumps. Neither replaces the other, and human votes still decide the ship call.',
    mode: 'both',
    judge: { text: 'Judge: meaning, sampled', tone: 'var(--accent)' },
    check: { text: 'Frame check: every frame', tone: 'var(--ok)' },
  },
];

function cellStyle(i: number, mode: Mode): { stroke: string; fill?: string } {
  const flicker = i === FLICKER;
  const jump = i >= FLICKER - 1 && i <= FLICKER + 1;
  const sampled = i % COLS === 0;
  if (mode === 'plain') return { stroke: 'var(--muted)' };
  if (mode === 'sampled') return sampled ? { stroke: 'var(--accent)', fill: 'var(--accent)' } : { stroke: 'var(--muted)' };
  if (mode === 'flicker') {
    if (flicker) return { stroke: 'var(--bad)', fill: 'var(--bad)' };
    return sampled ? { stroke: 'var(--accent)', fill: 'var(--accent)' } : { stroke: 'var(--muted)' };
  }
  if (mode === 'full') {
    if (flicker) return { stroke: 'var(--bad)', fill: 'var(--bad)' };
    if (jump) return { stroke: 'var(--warn)', fill: 'var(--warn)' };
    return { stroke: 'var(--ok)' };
  }
  if (flicker) return { stroke: 'var(--bad)', fill: 'var(--bad)' };
  if (jump) return { stroke: 'var(--warn)', fill: 'var(--warn)' };
  return sampled ? { stroke: 'var(--accent)', fill: 'var(--accent)' } : { stroke: 'var(--ok)' };
}

export default function Ai12VidFlicker() {
  return (
    <AnimFrame title="Why a judge on sampled frames misses a one-frame flicker" steps={steps} interval={6500}>
      {(_, s) => (
        <SketchSvg width={720} height={350} label={`A 120-frame clip in 8 rows of 15. Mode: ${s.mode}. Frame ${FLICKER} has a brightness dip.`}>
          {Array.from({ length: ROWS }, (_, r) => (
            <HandText key={`l${r}`} x={122} y={Y0 + r * ROW_H} size={TEXT_SIZES.note} anchor="end" color="var(--muted)">
              {`${r * COLS} to ${r * COLS + COLS - 1}`}
            </HandText>
          ))}
          {Array.from({ length: ROWS * COLS }, (_, i) => {
            const r = Math.floor(i / COLS);
            const c = i % COLS;
            const st = cellStyle(i, s.mode);
            return <SketchBox key={i} cx={X0 + c * PITCH} cy={Y0 + r * ROW_H} w={30} h={22} r={6} seed={seedOf(`vf-${i}`)} stroke={st.stroke} fill={st.fill} />;
          })}
          {s.judge && (
            <>
              <SketchBox cx={190} cy={310} w={300} h={44} r={8} seed={seedOf(`vf-j${s.judge.text}`)} stroke={s.judge.tone} />
              <HandText x={190} y={310} size={TEXT_SIZES.label} color={s.judge.tone}>{s.judge.text}</HandText>
            </>
          )}
          {s.check && (
            <>
              <SketchBox cx={520} cy={310} w={300} h={44} r={8} seed={seedOf(`vf-c${s.check.text}`)} stroke={s.check.tone} />
              <HandText x={520} y={310} size={TEXT_SIZES.label} color={s.check.tone}>{s.check.text}</HandText>
            </>
          )}
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
