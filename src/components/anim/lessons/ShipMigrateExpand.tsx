import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';
import { TONE, type Tone } from '../FlowDiagram';

/**
 * Rename the column "mobile" to "phone_number" without downtime, as expand, migrate, contract.
 * Each step is its own deploy. Apps show what each running version reads and writes.
 */

type Col = 'old' | 'new';

interface App {
  name: string;
  sub: string;
  reads: Col;
  writes: Col[];
}

interface Step {
  caption: string;
  headline: string;
  headTone: Tone;
  apps: App[];
  oldFill: number; // share of rows that hold a value in the old column (0 to 1)
  newFill: number;
  newExists: boolean;
  oldExists: boolean;
  oldTone?: Tone;
  note: string;
}

const A: App = { name: 'App v1', sub: 'uses mobile only', reads: 'old', writes: ['old'] };
const B: App = { name: 'App v2', sub: 'writes both', reads: 'old', writes: ['old', 'new'] };
const C: App = { name: 'App v3', sub: 'reads new, writes both', reads: 'new', writes: ['old', 'new'] };
const D: App = { name: 'App v4', sub: 'uses phone_number only', reads: 'new', writes: ['new'] };

const steps: Step[] = [
  {
    caption:
      'Start. The customers table has a column named mobile. Every row has a value in it. App version 1 reads and writes it. The goal: rename it to phone_number while the app keeps serving users. One rename statement would break the app, because servers running the old code would look for a column that no longer exists.',
    headline: 'Start: only the old column',
    headTone: 'muted',
    apps: [A],
    oldFill: 1,
    newFill: 0,
    newExists: false,
    oldExists: true,
    note: 'new column: not yet',
  },
  {
    caption:
      'Expand. A first deploy adds the new column, phone_number, empty and with no default. This is quick and the app does not notice. The table now supports both shapes. Version 1 keeps running and ignores the new column.',
    headline: 'Step 1: expand, add the new column',
    headTone: 'accent',
    apps: [A],
    oldFill: 1,
    newFill: 0,
    newExists: true,
    oldExists: true,
    note: 'new column: empty',
  },
  {
    caption:
      'A second deploy ships version 2, which writes every change to both columns. During the roll-out version 1 and version 2 run together, and both work. New and updated rows now fill the new column. Old rows are still empty there.',
    headline: 'Step 2: write to both columns',
    headTone: 'accent',
    apps: [A, B],
    oldFill: 1,
    newFill: 0.2,
    newExists: true,
    oldExists: true,
    note: 'new column: new rows only',
  },
  {
    caption:
      'Backfill. A separate job copies old values into the new column for existing rows, in small batches, with a pause between batches. The app keeps serving users the whole time. Version 2 keeps both columns in step for any row that changes meanwhile.',
    headline: 'Step 3: backfill in small batches',
    headTone: 'accent',
    apps: [B],
    oldFill: 1,
    newFill: 0.65,
    newExists: true,
    oldExists: true,
    note: 'copying batch by batch',
  },
  {
    caption:
      'Check, then switch reads. Once the backfill is finished and a check shows no row is missing a value, a third deploy ships version 3. It reads the new column but still writes both. If version 3 has a bug, you can go back to version 2, because the old column is still up to date.',
    headline: 'Step 4: switch reads to the new column',
    headTone: 'ok',
    apps: [B, C],
    oldFill: 1,
    newFill: 1,
    newExists: true,
    oldExists: true,
    note: 'both columns full',
  },
  {
    caption:
      'Stop writing the old column. A fourth deploy ships version 4, which uses only phone_number. Now the old column goes stale. Going back to version 3 still works, because version 3 reads the new column. Going back further, to a version that reads the old column, would show stale data. After this step, undoing gets harder, so wait until you are sure.',
    headline: 'Step 5: stop writing the old column',
    headTone: 'warn',
    apps: [C, D],
    oldFill: 1,
    newFill: 1,
    newExists: true,
    oldExists: true,
    oldTone: 'warn',
    note: 'old column is going stale',
  },
  {
    caption:
      'Contract. When no running version touches the old column, drop it. The rename took several separate changes, but the app never stopped working. Until step 5, each change could be undone on its own.',
    headline: 'Step 6: contract, drop the old column',
    headTone: 'ok',
    apps: [D],
    oldFill: 0,
    newFill: 1,
    newExists: true,
    oldExists: false,
    note: 'old column dropped',
  },
];

const APP_X = 120;
const APP_W = 170;
const COL_X = 520;
const COL_W = 300;
const ROW_Y = [86, 186];

function ColumnBar({ y, label, fill, tone, ghost, seed }: { y: number; label: string; fill: number; tone: string; ghost: boolean; seed: string }) {
  const fw = fill * (COL_W - 6);
  return (
    <>
      <SketchBox cx={COL_X} cy={y} w={COL_W} h={44} r={8} seed={seedOf(`${seed}box`)} stroke={ghost ? 'var(--muted)' : 'var(--fg)'} dashed={ghost} />
      {!ghost && fw > 4 && <SketchBox cx={COL_X - COL_W / 2 + 3 + fw / 2} cy={y} w={fw} h={36} r={6} seed={seedOf(`${seed}fill${Math.round(fill * 100)}`)} stroke={tone} fill={tone} />}
      <HandText x={COL_X} y={y} size={TEXT_SIZES.label} mono color={ghost ? 'var(--muted)' : undefined} halo>
        {label}
      </HandText>
    </>
  );
}

export default function ShipMigrateExpand() {
  return (
    <AnimFrame title="Rename a column in separate, safe deploys" steps={steps} interval={5200}>
      {(_, st) => {
        const oldTone = st.oldTone ? TONE[st.oldTone] : 'var(--ok)';
        const newCol = ROW_Y[1];
        const oldCol = ROW_Y[0];
        const slotY = st.apps.length === 1 ? [136] : [ROW_Y[0], ROW_Y[1]];
        return (
          <SketchSvg width={720} height={290} label="Apps of different versions and the two columns they read and write during a column rename">
            <HandText x={24} y={22} size={TEXT_SIZES.heading} anchor="start" color={TONE[st.headTone]}>
              {st.headline}
            </HandText>
            {st.apps.map((app, k) => {
              const y = slotY[k];
              return (
                <g key={app.name}>
                  <SketchBox cx={APP_X} cy={y} w={APP_W} h={60} r={8} seed={seedOf(app.name)} stroke="var(--fg)" fill="var(--surface)" />
                  <HandText x={APP_X} y={y - 11} size={TEXT_SIZES.label}>
                    {app.name}
                  </HandText>
                  <HandText x={APP_X} y={y + 12} size={TEXT_SIZES.note} color="var(--muted)">
                    {app.sub}
                  </HandText>
                  {(['old', 'new'] as Col[]).map((c) => {
                    const exists = c === 'old' ? st.oldExists : st.newExists;
                    const w = app.writes.includes(c);
                    const rd = app.reads === c;
                    if (!exists || (!w && !rd)) return null;
                    const ty = c === 'old' ? oldCol : newCol;
                    const from: [number, number] = [APP_X + APP_W / 2 + 6, y];
                    const to: [number, number] = [COL_X - COL_W / 2 - 8, ty];
                    return (
                      <SketchArrow
                        key={c}
                        points={rd && !w ? [to, from] : [from, to]}
                        head={rd && w ? 'both' : 'end'}
                        dashed={rd && !w}
                        stroke={rd ? 'var(--accent)' : 'var(--fg)'}
                        seed={seedOf(`${app.name}${c}`)}
                      />
                    );
                  })}
                </g>
              );
            })}
            <ColumnBar y={oldCol} label="mobile" fill={st.oldExists ? st.oldFill : 0} tone={oldTone} ghost={!st.oldExists} seed="old" />
            <ColumnBar y={newCol} label="phone_number" fill={st.newFill} tone="var(--ok)" ghost={!st.newExists} seed="new" />
            <HandText x={COL_X} y={newCol + 38} size={TEXT_SIZES.note} color="var(--muted)">
              {st.note}
            </HandText>
            <HandText x={24} y={256} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              Arrow into a column: the app writes it. Dashed arrow out of a column: the app reads it.
            </HandText>
            <HandText x={24} y={276} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
              Arrow with two heads: the app reads and writes the same column.
            </HandText>
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
