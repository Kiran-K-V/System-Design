import { motion } from 'motion/react';
import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchCylinder, SketchSvg, STROKE, TEXT_SIZES, seedOf } from '../sketch';

/** How many parts of each paint are in a bucket. */
interface Recipe {
  yellow?: number;
  red?: number;
  blue?: number;
}

type Rgb = [number, number, number];

// Paint is the data here, so these are real colors and not theme tones.
const PAINT: Record<keyof Recipe, Rgb> = {
  yellow: [245, 200, 40],
  red: [205, 40, 90],
  blue: [30, 90, 220],
};

/** Weighted geometric mean: mixes like paint, and depends only on the recipe, never on the order. */
function mix(recipe: Recipe): string {
  const parts = Object.entries(recipe) as [keyof Recipe, number][];
  const total = parts.reduce((sum, [, n]) => sum + n, 0);
  const channel = (c: number) => Math.round(Math.exp(parts.reduce((sum, [p, n]) => sum + n * Math.log(PAINT[p][c]), 0) / total));
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

const YELLOW: Recipe = { yellow: 1 };
const YOUR_MIX: Recipe = { yellow: 1, red: 1 };
const SERVER_MIX: Recipe = { yellow: 1, blue: 1 };
const FINAL: Recipe = { yellow: 1, red: 1, blue: 1 };
const WATCHER_MIX: Recipe = { yellow: 2, red: 1, blue: 1 };

const AGREE = 0;
const PICK = 1;
const MIX = 2;
const SWAP = 3;
const ARRIVE = 4;
const ADD = 5;
const ATTACK = 6;
const REAL = 7;

const steps = [
  { caption: 'You and the server agree on a public color: yellow. This happens in the open, so the watcher knows it too.' },
  { caption: 'Each side picks a private color. Yours is red. The server picks blue. A private color never leaves its owner.' },
  { caption: 'Each side mixes its private color into the yellow. The mix hides the private color, because nobody can take paint back out of a mix.' },
  { caption: 'The two mixed buckets cross the public road. The watcher sees both and keeps a copy of each.' },
  { caption: 'You now hold the bucket the server mixed, and the server holds yours. Each bucket needs only one more color.' },
  { caption: 'Each side adds its own private color to the bucket it received. Both buckets now contain yellow, red and blue. The order was different, but the final color is the same.' },
  { caption: 'The watcher tries to cheat and mixes the two copies. That puts yellow in twice, so the color is wrong. The watcher needs pure red or pure blue, and neither one was ever on the road.' },
  { caption: 'In TLS, the private color is a secret number and the mixed bucket is the key share. The final color is the shared secret. The two sides agreed on it, but never sent it.' },
];

const HOME_Y = 136;
const POT_Y = 340;
const YOU_X = 120;
const ROAD_X = 360;
const SERVER_X = 600;

function Bucket({ id, x, y, recipe, label, w = 68, h = 58, labelColor }: { id: string; x: number; y: number; recipe: Recipe; label: string; w?: number; h?: number; labelColor?: string }) {
  const rx = w / 2;
  const ry = Math.min(10, h / 6);
  const top = -h / 2 + ry;
  const bottom = h / 2 - ry;
  const fill = { fill: mix(recipe), transition: 'fill 700ms ease' };
  const lines = label.split('\n').length;
  return (
    <motion.g initial={false} animate={{ x, y }} transition={{ duration: 0.8, ease: 'easeInOut' }}>
      <path d={`M${-rx} ${top} A${rx} ${ry} 0 0 1 ${rx} ${top} L${rx} ${bottom} A${rx} ${ry} 0 0 1 ${-rx} ${bottom} Z`} style={fill} />
      <ellipse cx={0} cy={top} rx={rx} ry={ry} fill="#fff" opacity={0.25} />
      <SketchCylinder cx={0} cy={0} w={w} h={h} seed={seedOf(`kx-${id}`)} />
      <HandText key={label} x={0} y={h / 2 + 6 + lines * 9} size={TEXT_SIZES.note} color={labelColor}>
        {label}
      </HandText>
    </motion.g>
  );
}

function Scene({ step }: { step: number }) {
  const real = step === REAL;
  const swapping = step === SWAP;
  const pouring = step === MIX || step === ADD;

  // Each bucket keeps its identity, so the reader can follow it across the road.
  const bucket = (mine: Recipe, mineLabel: string) => {
    if (real) return { recipe: FINAL, label: 'shared secret', labelColor: 'var(--ok)' };
    if (step >= ADD) return { recipe: FINAL, label: 'yellow + red + blue' };
    if (step >= MIX) return { recipe: mine, label: mineLabel };
    return { recipe: YELLOW, label: 'yellow' };
  };
  const arrived = step >= ARRIVE;

  return (
    <SketchSvg width={720} height={450} label="Key exchange shown as two sides mixing paint while a watcher looks on">
      <SketchBox cx={YOU_X} cy={225} w={192} h={402} r={8} seed={seedOf('kx-you')} stroke="var(--muted)" fill="var(--surface)" />
      <SketchBox cx={SERVER_X} cy={225} w={192} h={402} r={8} seed={seedOf('kx-server')} stroke="var(--muted)" fill="var(--surface)" />
      <SketchBox cx={ROAD_X} cy={348} w={256} h={156} r={8} seed={seedOf('kx-watcher')} stroke={step === ATTACK ? 'var(--bad)' : 'var(--muted)'} dashed />
      <HandText x={YOU_X} y={52} size={TEXT_SIZES.heading}>You</HandText>
      <HandText x={ROAD_X} y={52} size={TEXT_SIZES.heading}>Public road</HandText>
      <HandText x={SERVER_X} y={52} size={TEXT_SIZES.heading}>Server</HandText>
      <HandText x={ROAD_X} y={292} size={TEXT_SIZES.label} color="var(--muted)">Watcher has</HandText>

      {step === AGREE && (
        <>
          <SketchArrow points={[[312, HOME_Y], [170, HOME_Y]]} seed={seedOf('kx-agree-l')} stroke="var(--accent)" />
          <SketchArrow points={[[408, HOME_Y], [550, HOME_Y]]} seed={seedOf('kx-agree-r')} stroke="var(--accent)" />
        </>
      )}
      {step <= MIX && <Bucket id="public" x={ROAD_X} y={HOME_Y} recipe={YELLOW} label="yellow" />}
      {step >= ADD && (
        <>
          <SketchArrow points={[[228, HOME_Y], [492, HOME_Y]]} head="both" seed={seedOf('kx-same')} stroke="var(--ok)" strokeWidth={STROKE.emphasis} />
          <HandText x={ROAD_X} y={HOME_Y - 20} size={TEXT_SIZES.label} color="var(--ok)">same color</HandText>
        </>
      )}

      {step >= PICK && (
        <>
          <Bucket id="red" x={YOU_X} y={POT_Y} w={48} h={42} recipe={{ red: 1 }} label={real ? 'your secret number' : 'private red'} />
          <Bucket id="blue" x={SERVER_X} y={POT_Y} w={48} h={42} recipe={{ blue: 1 }} label={real ? 'its secret number' : 'private blue'} />
        </>
      )}
      {pouring &&
        [YOU_X, SERVER_X].map((x) => (
          <SketchArrow key={`${step}-${x}`} points={[[x, POT_Y - 28], [x, HOME_Y + 62]]} seed={seedOf(`kx-pour-${x}`)} stroke="var(--accent)" strokeWidth={STROKE.emphasis} />
        ))}

      <Bucket id="yours" x={swapping ? ROAD_X : arrived ? SERVER_X : YOU_X} y={swapping ? 104 : HOME_Y} {...bucket(YOUR_MIX, 'yellow + red')} />
      <Bucket id="servers" x={swapping ? ROAD_X : arrived ? YOU_X : SERVER_X} y={swapping ? 204 : HOME_Y} {...bucket(SERVER_MIX, 'yellow + blue')} />

      <WatcherShelf step={step} />
    </SketchSvg>
  );
}

function WatcherShelf({ step }: { step: number }) {
  const y = 340;
  const small = { y, w: 46, h: 40 };
  if (step < SWAP) return <Bucket id="w-yellow" x={ROAD_X} {...small} recipe={YELLOW} label="yellow" />;
  const attacked = step >= ATTACK;
  const real = step === REAL;
  return (
    <>
      <Bucket id="w-yours" x={attacked ? 276 : 306} {...small} recipe={YOUR_MIX} label={real ? 'key\nshare' : 'yellow\n+ red'} />
      <Bucket id="w-servers" x={attacked ? 350 : 414} {...small} recipe={SERVER_MIX} label={real ? 'key\nshare' : 'yellow\n+ blue'} />
      {attacked && (
        <>
          <HandText x={313} y={y} size={TEXT_SIZES.heading}>+</HandText>
          <HandText x={390} y={y} size={TEXT_SIZES.heading}>=</HandText>
          <Bucket id="w-mix" x={434} {...small} recipe={WATCHER_MIX} label={real ? 'not the\nsecret' : '2 yellow\n+ red + blue'} labelColor="var(--bad)" />
        </>
      )}
    </>
  );
}

export default function KeyExchangePaint() {
  return (
    <AnimFrame title="Key exchange: agree on a secret in public" steps={steps} interval={4200}>
      {(i) => <Scene step={i} />}
    </AnimFrame>
  );
}
