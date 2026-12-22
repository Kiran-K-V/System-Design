import { useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import AnimFrame from '../AnimFrame';
import Stage3D from '../three/Stage3D';
import { Cube, type Vec3 } from '../three/blocks';
import { Tag } from '../three/extras';
import { HintContext, TOON_GRADIENT, useWake } from '../three/ink';
import { MAX_DT, usePalette, useReducedMotion, type Palette } from '../three/theme';

/**
 * Attention scores as sheets of bars: one row per reading word, one column per word it looks at, one sheet per head.
 * The first sheet never moves. Longer text grows out of the same corner, so the old block stays visible inside the new one.
 * Counts are tiny on purpose, and the scores are examples.
 */

const WORDS = ['The', 'dog', 'wagged', 'its'];
/** Example scores of the first head for the four words. */
const FIRST: number[][] = [[0.9], [0.35, 0.75], [0.15, 0.85, 0.4], [0.12, 1, 0.45, 0.25]];
const MAX_N = 16;
const MAX_HEADS = 6;
const GAP = 1.6;
/** Side of the piece that the GPU works on in the last step, in words. */
const PIECE = 4;

/** Which bars a step adds. They appear in order and carry the "new" color, so the reader sees what grew. */
type Mode = 'row' | 'rows' | 'heads' | 'grow' | 'pieces';

interface Step {
  caption: string;
  mode: Mode;
  words: number;
  heads: number;
  /** Text length of the step before, when this step makes the text longer. */
  before?: number;
  distance: number;
  view: [number, number];
}

const steps: Step[] = [
  {
    caption: `The model has just read the word "its". One attention head scores how much "its" looks at each word so far. Each bar is one score, and a taller bar means a stronger look. The bar at "dog" is the tallest: the head links "its" to "dog".`,
    mode: 'row',
    words: 4,
    heads: 1,
    distance: 9.5,
    view: [0.55, -0.5],
  },
  {
    caption: 'Every word makes a row like this, so the rows form a sheet. A word may look back, but not ahead. That is why the first rows are short, and why almost half of the sheet stays empty.',
    mode: 'rows',
    words: 4,
    heads: 1,
    distance: 9.5,
    view: [0.75, -0.5],
  },
  {
    caption: 'A model has many heads, and each head looks for something else. So each head fills its own sheet, and the sheets pile up into a block. This picture has 6 heads. Real models have dozens, and every layer has its own block.',
    mode: 'heads',
    words: 4,
    heads: 6,
    distance: 18,
    view: [0.35, -0.6],
  },
  {
    caption: 'Now give the model twice as much text. The outline marks the old block. Each sheet gets twice as wide and twice as deep, so it needs four times the space.',
    mode: 'grow',
    words: 8,
    heads: 6,
    before: 4,
    distance: 25,
    view: [0.5, 2.25],
  },
  {
    caption: 'Double the text again, and the block takes four times the space again. The cost follows the square of the text length. The simple method writes this whole block into GPU memory. With long text, it does not fit.',
    mode: 'grow',
    words: 16,
    heads: 6,
    before: 8,
    distance: 37,
    view: [0.55, 2.25],
  },
  {
    caption: 'The fix, shown for one head: work on one small piece at a time. The GPU computes the scores of a piece, adds them to a short running result for each row, and throws the scores away. Memory stays small. But every piece still has to be computed, so the work still follows the square.',
    mode: 'pieces',
    words: 16,
    heads: 1,
    distance: 33,
    view: [0.8, -0.5],
  },
];

export default function Ai1AttnCube3D() {
  const p = usePalette();
  return (
    <AnimFrame title="The score block: how attention grows with text length" steps={steps} interval={7000}>
      {(i, s) => <Scene index={i} step={s} p={p} />}
    </AnimFrame>
  );
}

/** Box around the first `n` words of every sheet. */
const blockBox = (n: number, heads: number): { pos: Vec3; size: Vec3 } => ({
  pos: [(n - 1) / 2, (-(heads - 1) * GAP) / 2 + 0.5, (n - 1) / 2],
  size: [n + 0.1, (heads - 1) * GAP + 1.2, n + 0.1],
});

function Scene({ index, step, p }: { index: number; step: Step; p: Palette }) {
  const { mode, words: n, heads, before } = step;
  const mid = (n - 1) / 2;
  const front = n - 0.5;
  const named = n === WORDS.length && heads === 1;
  // In the growth steps the reader looks from the corner of the first word, so the old block stands in front.
  const side = before ? -0.5 - n * 0.09 : front + n * 0.09;
  const old = blockBox(before ?? n, heads);

  const legend = [
    ...(mode === 'row' || mode === 'rows' ? [{ label: 'Scores of the newest word', color: p.accent }] : []),
    ...(mode === 'heads' || mode === 'grow' ? [{ label: 'New in this step', color: p.warn }] : []),
    ...(mode === 'pieces'
      ? [
          { label: 'Piece in memory now', color: p.accent },
          { label: 'Running result, one per row', color: p.ok },
        ]
      : [{ label: 'Empty: a later word, off limits' }]),
  ];

  return (
    <Stage3D
      label={`Attention scores as bars on sheets: ${n} words by ${n} words, ${heads} ${heads === 1 ? 'sheet' : 'sheets, one per head'}.`}
      distance={step.distance}
      focus={[mid + (mode === 'pieces' ? 1.5 : 0), (-(heads - 1) * GAP) / 2, mid]}
      view={step.view}
      legend={legend}
      angle={steps[0].view}
    >
      <Bars index={index} step={step} p={p} />
      <Cube {...old} color={p.fg} face={0} edge={before ? 0.9 : 0} edgeColor={p.fg} />

      <Tag position={[-1.5, 0, 3]} text="its looks at" color="var(--accent)" show={named} />
      {/* On a phone the labels compete for room and earlier ones win, so "dog" goes first: the caption is about it. */}
      {[1, 3, 0, 2].map((j) => (
        <Tag key={`c${j}`} position={[j, 0, WORDS.length - 0.05]} text={WORDS[j]} show={named} />
      ))}
      {WORDS.slice(0, -1).map((w, i) => (
        <Tag key={`r${w}`} position={[-1.1, 0, i]} text={w} show={named && mode === 'rows'} />
      ))}
      <Tag position={[mid, -(heads - 1) * GAP, side]} text={`${n} words`} show={!named} />
      <Tag position={[-0.5 - n * 0.13, -(heads - 1) * GAP, mid]} text={`${n} words`} show={!named} />
      <Tag position={[n, (-(heads - 1) * GAP) / 2, before ? -0.5 : front]} text={`${heads} heads`} show={heads > 1} />
    </Stage3D>
  );
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const HIDDEN = 0.0001;
const CELLS = Array.from({ length: MAX_HEADS * MAX_N * MAX_N }, (_, k) => ({
  h: Math.floor(k / (MAX_N * MAX_N)),
  i: Math.floor(k / MAX_N) % MAX_N,
  j: k % MAX_N,
}));
/** Pieces that hold at least one allowed score, in the order the GPU visits them. */
const PIECES = Array.from({ length: (MAX_N / PIECE) ** 2 }, (_, k) => ({ row: Math.floor(k / (MAX_N / PIECE)), col: k % (MAX_N / PIECE) })).filter((q) => q.col <= q.row);
const PIECE_SECONDS = 0.55;

/** A fixed example score between 0 and 1, so every page load draws the same bars. */
function score(h: number, i: number, j: number): number {
  if (h === 0 && i < WORDS.length) return FIRST[i][j];
  const x = Math.sin(h * 53.7 + i * 12.9 + j * 78.2) * 43758.5;
  return 0.12 + 0.88 * (x - Math.floor(x)) ** 3;
}

/** Tells if this step adds the bar, and how long the bar waits before it grows. Null means it was there before. */
function arrival({ mode, before = 0 }: Step, h: number, i: number, j: number): number | null {
  if (mode === 'row') return 0.4 + j * 0.4;
  if (mode === 'rows') return i < WORDS.length - 1 ? 0.3 + i * 0.5 + j * 0.12 : null;
  if (mode === 'heads') return h > 0 ? 0.2 + h * 0.3 : null;
  if (mode === 'grow') return i >= before || j >= before ? 0.4 + ((Math.max(i, j) - before) / before) * 1.8 : null;
  return null;
}

/** All bars, the empty places under them, and the running result, drawn in three calls. */
function Bars({ index, step, p }: { index: number; step: Step; p: Palette }) {
  const reduced = useReducedMotion();
  const wake = useWake();
  const hint = useContext(HintContext);
  const bars = useRef<THREE.InstancedMesh>(null);
  const pads = useRef<THREE.InstancedMesh>(null);
  const results = useRef<THREE.InstancedMesh>(null);
  const clock = useRef({ index: -1, time: 0 }).current;
  const now = useRef({
    bar: new Float32Array(CELLS.length),
    pad: new Float32Array(CELLS.length),
    y: new Float32Array(CELLS.length),
    result: new Float32Array(MAX_N),
    color: CELLS.map(() => new THREE.Color(p.muted)),
  }).current;
  const tones = useMemo(
    () => ({ plain: new THREE.Color(p.muted).lerp(new THREE.Color(p.surface), 0.3), active: new THREE.Color(p.accent), fresh: new THREE.Color(p.warn) }),
    [p],
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    for (const mesh of [bars.current, pads.current, results.current]) {
      if (!mesh) continue;
      // The bars move, so the bounds used for hover checks must cover every place they can reach.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, -4, 8), 20);
      dummy.scale.setScalar(HIDDEN);
      dummy.updateMatrix();
      for (let k = 0; k < mesh.count; k++) mesh.setMatrixAt(k, dummy.matrix);
    }
    CELLS.forEach((_, k) => bars.current?.setColorAt(k, now.color[k]));
  }, [dummy, now]);

  useFrame((_, rawDt) => {
    const [barMesh, padMesh, resultMesh] = [bars.current, pads.current, results.current];
    if (!barMesh || !padMesh || !resultMesh) return;
    if (clock.index !== index) Object.assign(clock, { index, time: 0 });
    const dt = Math.min(rawDt, MAX_DT);
    clock.time = reduced ? Infinity : clock.time + dt;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 8);
    const { mode, words, heads } = step;
    const at = Math.min(PIECES.length - 1, Math.floor(clock.time / PIECE_SECONDS));
    const piece = PIECES[at];
    let moving = mode === 'pieces' && at < PIECES.length - 1;
    const glide = (list: Float32Array, n: number, goal: number) => {
      if (Math.abs(goal - list[n]) > 0.002) moving = true;
      return (list[n] += (goal - list[n]) * k);
    };

    CELLS.forEach(({ h, i, j }, n) => {
      const inside = h < heads && i < words && j < words;
      const wait = arrival(step, h, i, j);
      const ready = wait === null || clock.time >= wait;
      const allowed = inside && j <= i && (mode !== 'row' || i === WORDS.length - 1);
      const inPiece = Math.floor(i / PIECE) === piece.row && Math.floor(j / PIECE) === piece.col;
      const shown = allowed && ready && (mode !== 'pieces' || inPiece);
      if (allowed && !ready) moving = true;

      const tall = heads === 1 && mode !== 'pieces' ? 1.5 : 1.1;
      // A finished piece vanishes at once: only one piece is ever in memory.
      if (mode === 'pieces' && !shown && h === 0) now.bar[n] = 0;
      const height = glide(now.bar, n, shown ? 0.1 + score(h, i, j) * tall : 0);
      const pad = glide(now.pad, n, inside && (ready || mode === 'row' || mode === 'rows') ? 0.9 : 0);
      const y = glide(now.y, n, h < heads ? -h * GAP : 0);

      dummy.position.set(j, y + height / 2, i);
      dummy.scale.set(height < 0.01 ? HIDDEN : 0.78, Math.max(height, HIDDEN), height < 0.01 ? HIDDEN : 0.78);
      dummy.updateMatrix();
      barMesh.setMatrixAt(n, dummy.matrix);
      dummy.position.set(j, y - 0.03, i);
      dummy.scale.set(Math.max(pad, HIDDEN), pad < 0.01 ? HIDDEN : 0.05, Math.max(pad, HIDDEN));
      dummy.updateMatrix();
      padMesh.setMatrixAt(n, dummy.matrix);

      const newest = (mode === 'row' || mode === 'rows') && i === WORDS.length - 1;
      const tone = newest || mode === 'pieces' ? tones.active : wait !== null && mode !== 'rows' ? tones.fresh : tones.plain;
      barMesh.setColorAt(n, now.color[n].lerp(tone, k));
    });

    for (let i = 0; i < MAX_N; i++) {
      // A row's result grows a little with every piece of that row the GPU has finished.
      const done = PIECES.slice(0, at + 1).filter((q) => q.row === Math.floor(i / PIECE)).length;
      const height = glide(now.result, i, mode === 'pieces' && done ? 0.3 + done * 0.3 : 0);
      dummy.position.set(MAX_N + 1, height / 2, i);
      dummy.scale.set(height < 0.01 ? HIDDEN : 1, Math.max(height, HIDDEN), height < 0.01 ? HIDDEN : 0.78);
      dummy.updateMatrix();
      resultMesh.setMatrixAt(i, dummy.matrix);
    }

    barMesh.instanceMatrix.needsUpdate = padMesh.instanceMatrix.needsUpdate = resultMesh.instanceMatrix.needsUpdate = true;
    if (barMesh.instanceColor) barMesh.instanceColor.needsUpdate = true;
    if (moving) wake();
  });

  const describe = (e: ThreeEvent<PointerEvent>) => {
    if (e.instanceId === undefined) return;
    e.stopPropagation();
    const { h, i, j } = CELLS[e.instanceId];
    const name = (n: number) => (step.words === WORDS.length ? `"${WORDS[n]}"` : `word ${n + 1}`);
    hint?.show(`Head ${h + 1}: how much ${name(i)} looks at ${name(j)}.`, e.nativeEvent.clientX, e.nativeEvent.clientY);
  };

  return (
    <>
      <instancedMesh ref={bars} args={[BOX, undefined, CELLS.length]} frustumCulled={false} onPointerMove={describe} onPointerOut={() => hint?.hide()}>
        <meshToonMaterial gradientMap={TOON_GRADIENT} />
      </instancedMesh>
      <instancedMesh ref={pads} args={[BOX, undefined, CELLS.length]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial color={p.fg} transparent opacity={0.13} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={results} args={[BOX, undefined, MAX_N]} frustumCulled={false} raycast={() => null}>
        <meshToonMaterial color={p.ok} gradientMap={TOON_GRADIENT} />
      </instancedMesh>
    </>
  );
}
