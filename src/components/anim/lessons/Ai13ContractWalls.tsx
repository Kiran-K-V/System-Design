import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type Wall = 'api' | 'data' | 'behaviour';

interface Chip {
  label: string;
  wall: Wall;
  stopped: string;
}

const CHIPS: Chip[] = [
  { label: 'quantity: -2', wall: 'api', stopped: 'stopped: API contract' },
  { label: 'user that is gone', wall: 'data', stopped: 'stopped: foreign key' },
  { label: 'same key twice', wall: 'data', stopped: 'stopped: unique key' },
  { label: 'payment times out', wall: 'behaviour', stopped: 'handled: tested case' },
];

interface Step {
  caption: string;
  /** Number of walls built so far, 0 to 3. Step 4 is the same walls with new code inside. */
  walls: number;
  swap?: boolean;
}

const steps: Step[] = [
  {
    walls: 0,
    caption:
      'An agent built the orders service from one line. Four real inputs arrive: a negative quantity, an order for a user who is gone, the same idempotency key sent twice by a phone that retried, and a payment call that times out half way. With no walls, the code takes all four.',
  },
  {
    walls: 1,
    caption:
      'Wall one: the API contract. It says quantity must be at least 1, so the negative quantity bounces at the edge with a 422 error. The other three have a valid shape, so they pass this wall.',
  },
  {
    walls: 2,
    caption:
      'Wall two: the data contract. The database refuses an order for a user that has no row, and a second order with a key it has already seen. This holds even if two requests arrive at the same instant, because the database decides, not the code.',
  },
  {
    walls: 3,
    caption:
      'Wall three: the behaviour contract. Its failure list says: if the payment call times out after the order is saved, the order stays pending and a retry finishes it. A test checks that line, so the agent must write code that handles it.',
  },
  {
    walls: 3,
    swap: true,
    caption:
      'The walls stay when the code changes. Another agent, or a rewrite next month, can replace everything inside. The walls still say what is wrong. You review the small, stable walls with care, not every line inside them.',
  },
];

const CX = 480;
const CY = 200;
const SRC_X = 221;
const CODE_W = 150;
const RING: Record<Wall, { w: number; h: number; label: string; labelY: number }> = {
  api: { w: 390, h: 300, label: 'API contract', labelY: 67 },
  data: { w: 310, h: 230, label: 'Data contract', labelY: 102 },
  behaviour: { w: 230, h: 160, label: 'Behaviour contract', labelY: 137 },
};
const ORDER: Wall[] = ['api', 'data', 'behaviour'];

export default function Ai13ContractWalls() {
  return (
    <AnimFrame title="Walls around the agent's code" steps={steps} interval={6500}>
      {(_, s) => (
        <SketchSvg
          width={720}
          height={400}
          label="Four bad inputs on the left. The agent's code sits in the middle. Each step adds one contract wall around it, and the inputs that wall covers are stopped."
        >
          {ORDER.map((w, i) => {
            if (s.walls <= i) return null;
            const r = RING[w];
            const newest = s.walls === i + 1 && !s.swap;
            return (
              <g key={w}>
                <SketchBox
                  cx={CX}
                  cy={CY}
                  w={r.w}
                  h={r.h}
                  r={16}
                  seed={seedOf(`cw${w}`)}
                  stroke={newest ? 'var(--accent)' : 'var(--ok)'}
                  strokeWidth={newest ? 2.2 : 1.4}
                />
                <HandText x={CX} y={r.labelY} size={TEXT_SIZES.note} color={newest ? 'var(--accent)' : 'var(--ok)'}>
                  {r.label}
                </HandText>
              </g>
            );
          })}

          <SketchBox
            cx={CX}
            cy={CY}
            w={CODE_W}
            h={90}
            r={8}
            seed={seedOf('cwcode')}
            stroke={s.swap ? 'var(--accent)' : 'var(--muted)'}
            strokeWidth={s.swap ? 2.2 : 1.4}
            fill={s.swap ? 'var(--accent)' : 'var(--muted)'}
          />
          <HandText x={CX} y={CY} size={TEXT_SIZES.label} color="var(--fg)">
            {s.swap ? 'New code\ninside' : "Agent's\ncode"}
          </HandText>

          {CHIPS.map((c, i) => {
            const y = 90 + i * 70;
            const wallIdx = ORDER.indexOf(c.wall);
            const stopped = s.walls > wallIdx;
            const targetY = CY + (y - 195) / 3;
            const targetX = CX - CODE_W / 2;
            let endX = targetX;
            let endY = targetY;
            if (stopped) {
              const r = RING[c.wall];
              endX = CX - r.w / 2;
              endY = y + ((targetY - y) * (endX - SRC_X)) / (targetX - SRC_X);
            }
            const tone = stopped ? 'var(--ok)' : 'var(--bad)';
            return (
              <g key={c.label}>
                <SketchBox cx={120} cy={y} w={190} h={44} r={8} seed={seedOf(`cwc${i}`)} stroke="var(--muted)" />
                <HandText x={120} y={y} size={TEXT_SIZES.label} color="var(--fg)">
                  {c.label}
                </HandText>
                <SketchArrow points={[[SRC_X, y], [endX - (stopped ? 2 : 6), endY]]} seed={seedOf(`cwa${i}${stopped}`)} stroke={tone} head={stopped ? 'none' : 'end'} />
                <HandText x={120} y={y + 36} size={TEXT_SIZES.note} color={tone}>
                  {stopped ? c.stopped : 'got in'}
                </HandText>
              </g>
            );
          })}
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
