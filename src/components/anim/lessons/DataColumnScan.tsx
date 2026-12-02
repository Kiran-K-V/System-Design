import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

/**
 * The same six-row table, stored by rows and by columns, and which disk blocks a "sum amount by city" query must read.
 * Everything is a pure function of the step.
 */

const COLS = ['id', 'city', 'item', 'amount', 'status'];
const ROWS = [
  ['1', 'Mumbai', 'shirt', '499', 'paid'],
  ['2', 'Mumbai', 'shoes', '899', 'paid'],
  ['3', 'Delhi', 'phone', '12999', 'paid'],
  ['4', 'Delhi', 'shirt', '499', 'returned'],
  ['5', 'Mumbai', 'bag', '650', 'paid'],
  ['6', 'Pune', 'shoes', '899', 'paid'],
];
const NEEDED = [1, 3];
const DICT: Record<string, string> = { Mumbai: '0', Delhi: '1', Pune: '2' };

type Mode = 'table' | 'rows' | 'cols';

interface Step {
  caption: string;
  mode: Mode;
  /** The query runs on this layout. */
  scan?: boolean;
  /** City strip drawn as small numbers. */
  dict?: boolean;
}

const STEPS: Step[] = [
  { caption: 'An orders table with six rows and five columns. The dashboard asks: total amount for each city. To answer, it needs only two columns, city and amount. The other three do not matter to this query.', mode: 'table' },
  { caption: 'Layout 1, by rows. A disk reads and writes in blocks, which are fixed chunks of space. A row store packs whole rows next to each other, so each block here holds two complete rows. This is how the databases in the earlier lessons store a table.', mode: 'rows' },
  { caption: 'The query runs on the row layout. Every row sits in some block, and a block can only be read whole. So all 3 blocks are read, and the machine must step past id, item and status in every row to reach the 2 cells it needs. With millions of rows, most of the bytes read are thrown away.', mode: 'rows', scan: true },
  { caption: 'Layout 2, by columns. Each column is stored on its own, as one strip of values in row order. The row for order 3 is now split across five strips. Reading one whole row got slower. We will come back to that.', mode: 'cols' },
  { caption: 'The same query on the column layout. It opens the city strip and the amount strip. The other three strips are never touched. It read 2 strips instead of everything. The work now grows with the columns the query uses, not with the width of the table.', mode: 'cols', scan: true },
  { caption: 'A strip holds one kind of value, so it compresses well. The city strip has only three different words. A column store can keep a small list (0 is Mumbai, 1 is Delhi, 2 is Pune) and write a small number per row. This is dictionary encoding. Less data on disk also means less to read.', mode: 'cols', scan: true, dict: true },
];

const W = 720;
const H = 350;

function Cell({ cx, cy, w, text, state, id }: { cx: number; cy: number; w: number; text: string; state: 'normal' | 'hot' | 'waste' | 'skip' | 'ok'; id: string }) {
  const stroke = state === 'hot' ? 'var(--accent)' : state === 'ok' ? 'var(--ok)' : state === 'skip' ? 'var(--muted)' : 'var(--fg)';
  const fill = state === 'hot' ? 'var(--accent)' : state === 'ok' ? 'var(--ok)' : state === 'waste' ? 'var(--warn)' : undefined;
  return (
    <g>
      <SketchBox cx={cx} cy={cy} w={w} h={28} r={6} seed={seedOf(id)} stroke={stroke} fill={fill} dashed={state === 'skip'} />
      <HandText x={cx} y={cy} size={TEXT_SIZES.note} color={state === 'skip' ? 'var(--muted)' : 'var(--fg)'}>
        {text}
      </HandText>
    </g>
  );
}

export default function DataColumnScan() {
  return (
    <AnimFrame title="Rows or columns: what a sum by city reads" steps={STEPS} interval={5200}>
      {(_, s) => {
        const counter =
          s.mode === 'rows' && s.scan ? 'Blocks read: 3 of 3' : s.mode === 'cols' && s.scan ? 'Strips read: 2 of 5' : '';
        return (
          <SketchSvg width={W} height={H} label="A table drawn by rows and by columns, with the blocks a sum by city query reads in each layout">
            <HandText x={24} y={22} size={TEXT_SIZES.note} anchor="start" mono color="var(--muted)">
              SUM(amount) GROUP BY city
            </HandText>
            {counter && (
              <HandText x={696} y={22} size={TEXT_SIZES.heading} anchor="end" color={s.mode === 'rows' ? 'var(--warn)' : 'var(--ok)'}>
                {counter}
              </HandText>
            )}

            {s.mode === 'table' && (
              <g>
                {COLS.map((c, ci) => (
                  <HandText key={c} x={110 + ci * 125} y={58} size={TEXT_SIZES.label} color={NEEDED.includes(ci) ? 'var(--accent)' : 'var(--muted)'}>
                    {c}
                  </HandText>
                ))}
                {ROWS.map((r, ri) =>
                  r.map((t, ci) => (
                    <Cell key={`${ri}-${ci}`} id={`t-${ri}-${ci}`} cx={110 + ci * 125} cy={92 + ri * 38} w={112} text={t} state={NEEDED.includes(ci) ? 'hot' : 'normal'} />
                  )),
                )}
              </g>
            )}

            {s.mode === 'rows' && (
              <g>
                {[0, 1, 2].map((b) => {
                  const cy = 96 + b * 100;
                  return (
                    <g key={b}>
                      <SketchBox cx={372} cy={cy} w={650} h={82} r={8} seed={seedOf(`blk-${b}`)} stroke={s.scan ? 'var(--accent)' : 'var(--fg)'} strokeWidth={s.scan ? 2.2 : 1.4} />
                      <HandText x={36} y={cy - 51} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
                        {`Block ${b + 1}`}
                      </HandText>
                      {[0, 1].map((k) => {
                        const ri = b * 2 + k;
                        return ROWS[ri].map((t, ci) => (
                          <Cell
                            key={`${ri}-${ci}`}
                            id={`r-${ri}-${ci}`}
                            cx={110 + ci * 125}
                            cy={cy - 14 + k * 34}
                            w={112}
                            text={t}
                            state={s.scan ? (NEEDED.includes(ci) ? 'hot' : 'waste') : 'normal'}
                          />
                        ));
                      })}
                    </g>
                  );
                })}
              </g>
            )}

            {s.mode === 'cols' && (
              <g>
                {COLS.map((c, ci) => {
                  const cy = 70 + ci * 50;
                  const needed = NEEDED.includes(ci);
                  const skipped = !!s.scan && !needed;
                  const hot = !!s.scan && needed;
                  const dictOn = !!s.dict && ci === 1;
                  return (
                    <g key={c}>
                      <HandText x={24} y={cy} size={TEXT_SIZES.label} anchor="start" color={skipped ? 'var(--muted)' : 'var(--fg)'}>
                        {c}
                      </HandText>
                      <SketchBox cx={380} cy={cy} w={512} h={40} r={8} seed={seedOf(`strip-${ci}`)} stroke={hot ? 'var(--accent)' : skipped ? 'var(--muted)' : 'var(--fg)'} strokeWidth={hot ? 2.2 : 1.4} dashed={skipped} />
                      {ROWS.map((r, ri) => (
                        <Cell
                          key={ri}
                          id={`c-${ci}-${ri}`}
                          cx={170 + ri * 84}
                          cy={cy}
                          w={72}
                          text={dictOn ? DICT[r[ci]] : r[ci]}
                          state={dictOn ? 'ok' : hot ? 'hot' : skipped ? 'skip' : 'normal'}
                        />
                      ))}
                      {skipped && (
                        <HandText x={660} y={cy} size={TEXT_SIZES.note} anchor="start" color="var(--muted)">
                          skipped
                        </HandText>
                      )}
                    </g>
                  );
                })}
                {s.dict && (
                  <HandText x={380} y={330} size={TEXT_SIZES.label} color="var(--ok)">
                    0 = Mumbai    1 = Delhi    2 = Pune
                  </HandText>
                )}
              </g>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
