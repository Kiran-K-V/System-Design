import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchCylinder, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type Level = 'pool' | 'bridge' | 'silo';

interface Step {
  caption: string;
  focus: Level | null;
  /** The filter is missing, so the request reads every row. */
  leak?: boolean;
}

const steps: Step[] = [
  {
    caption:
      'Three ways to keep tenants apart. Tenant A is the company that sends the request. B and C are other companies. Top row: one shared table, where every row carries a tenant label. Middle row: one database with a separate set of tables for each tenant. Bottom row: a separate database for each tenant.',
    focus: null,
  },
  {
    caption:
      'Pool. Tenant A’s request reads the shared table with the rule “only rows labelled A”. The only wall between A and the others is that filter in the query. It is cheap, because every tenant shares the same machines.',
    focus: 'pool',
  },
  {
    caption:
      'Now a developer forgets the filter in one query. The same request reads the whole table. Tenant A sees B’s and C’s rows. In a pool, one missing condition is the whole leak.',
    focus: 'pool',
    leak: true,
  },
  {
    caption:
      'Schema per tenant, a middle path. A schema is a named set of tables inside one database. The request goes to A’s own set, and the database walls between schemas keep the others out. The same database server still does all the work, so a heavy tenant can still slow it down.',
    focus: 'bridge',
  },
  {
    caption:
      'Silo. Each tenant has its own database, often its own servers too. A request for A cannot even reach B’s data. Isolation is strongest. The price is many databases to run, update and watch, and idle machines that cost money.',
    focus: 'silo',
  },
];

const BAND_H = 124;
const STEP_Y = 134;
const TOP = 12;
const cy = (i: number) => TOP + BAND_H / 2 + i * STEP_Y;
const LEVELS: { id: Level; name: string; sub: string; boundary: string }[] = [
  { id: 'pool', name: 'Pool', sub: 'shared table', boundary: 'wall: the WHERE filter' },
  { id: 'bridge', name: 'Bridge', sub: 'schema per tenant', boundary: 'wall: schema boundaries' },
  { id: 'silo', name: 'Silo', sub: 'database per tenant', boundary: 'wall: separate databases' },
];
const TENANTS = ['A', 'B', 'C'];
const CELLS = ['A', 'B', 'C', 'A', 'B', 'C', 'A', 'B'];

function Band({ i, level, s }: { i: number; level: (typeof LEVELS)[number]; s: Step }) {
  const y = cy(i);
  const on = s.focus === level.id;
  const dim = s.focus !== null && !on;
  const stroke = on ? 'var(--accent)' : 'var(--muted)';
  const reqStroke = on ? (s.leak ? 'var(--bad)' : 'var(--accent)') : 'var(--fg)';
  return (
    <g opacity={dim ? 0.4 : 1}>
      <SketchBox cx={360} cy={y} w={696} h={BAND_H - 12} r={16} dashed stroke={stroke} seed={seedOf(`band-${level.id}`)} />
      <HandText x={28} y={y - 14} size={TEXT_SIZES.heading} anchor="start">
        {level.name}
      </HandText>
      <HandText x={28} y={y + 10} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
        {level.sub}
      </HandText>

      <SketchBox cx={218} cy={y} w={92} h={44} r={8} seed={seedOf('req-' + level.id)} stroke={reqStroke} />
      <HandText x={218} y={y} size={TEXT_SIZES.label}>
        Tenant A
      </HandText>

      {level.id === 'pool' && <Pool y={y} on={on} leak={!!s.leak} />}
      {level.id === 'bridge' && <Bridge y={y} on={on} />}
      {level.id === 'silo' && <Silo y={y} on={on} />}

      {on && (
        <HandText x={28} y={y + 38} size={TEXT_SIZES.note} anchor="start" color={s.leak ? 'var(--bad)' : 'var(--accent)'}>
          {s.leak ? 'no filter: no wall' : level.boundary}
        </HandText>
      )}
    </g>
  );
}

function Pool({ y, on, leak }: { y: number; on: boolean; leak: boolean }) {
  const x0 = 353;
  return (
    <g>
      <SketchBox cx={500} cy={y} w={360} h={58} r={8} seed={seedOf('pool-table')} />
      {CELLS.map((t, k) => {
        const mine = t === 'A';
        const read = on && (mine || leak);
        const tone = !read ? undefined : mine ? 'var(--accent)' : 'var(--bad)';
        return (
          <g key={k}>
            <SketchBox cx={x0 + k * 42} cy={y} w={36} h={32} r={6} seed={seedOf(`cell-${k}`)} stroke={tone ?? 'var(--fg)'} fill={tone} fillStyle="solid" />
            <HandText x={x0 + k * 42} y={y + 1} size={TEXT_SIZES.label}>
              {t}
            </HandText>
          </g>
        );
      })}
      <SketchArrow points={[[270, y], [316, y]]} stroke={on ? (leak ? 'var(--bad)' : 'var(--accent)') : 'var(--muted)'} dashed={on && leak} seed={seedOf('pool-arrow')} />
      {on && (
        <HandText x={293} y={y - 18} size={TEXT_SIZES.note} color={leak ? 'var(--bad)' : 'var(--accent)'}>
          {leak ? 'all rows' : 'only A'}
        </HandText>
      )}
    </g>
  );
}

function Bridge({ y, on }: { y: number; on: boolean }) {
  return (
    <g>
      <SketchBox cx={500} cy={y} w={360} h={84} r={8} seed={seedOf('bridge-db')} />
      <HandText x={326} y={y - 31} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
        one database
      </HandText>
      {TENANTS.map((t, k) => (
        <g key={t}>
          <SketchBox cx={385 + k * 115} cy={y + 8} w={96} h={44} r={8} seed={seedOf(`schema-${t}`)} stroke={on && t === 'A' ? 'var(--accent)' : 'var(--fg)'} fill={on && t === 'A' ? 'var(--accent)' : undefined} fillStyle="solid" />
          <HandText x={385 + k * 115} y={y + 8} size={TEXT_SIZES.label}>
            {`schema ${t}`}
          </HandText>
        </g>
      ))}
      <SketchArrow points={[[270, y], [331, y + 8]]} stroke={on ? 'var(--accent)' : 'var(--muted)'} seed={seedOf('bridge-arrow')} />
    </g>
  );
}

function Silo({ y, on }: { y: number; on: boolean }) {
  return (
    <g>
      {TENANTS.map((t, k) => (
        <g key={t}>
          <SketchCylinder cx={385 + k * 115} cy={y} w={84} h={78} seed={seedOf(`silo-${t}`)} stroke={on && t === 'A' ? 'var(--accent)' : 'var(--fg)'} fill={on && t === 'A' ? 'var(--accent)' : undefined} fillStyle="solid" />
          <HandText x={385 + k * 115} y={y + 6} size={TEXT_SIZES.label}>
            {`DB ${t}`}
          </HandText>
        </g>
      ))}
      <SketchArrow points={[[270, y], [333, y]]} stroke={on ? 'var(--accent)' : 'var(--muted)'} seed={seedOf('silo-arrow')} />
    </g>
  );
}

export default function SecTenantLevels() {
  return (
    <AnimFrame title="Three levels of tenant isolation" steps={steps} interval={5200}>
      {(_, s) => (
        <SketchSvg width={720} height={TOP * 2 + STEP_Y * 2 + BAND_H} label="Pool, bridge and silo isolation: one shared table, one schema per tenant, and one database per tenant">
          {LEVELS.map((l, i) => (
            <Band key={l.id} i={i} level={l} s={s} />
          ))}
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
