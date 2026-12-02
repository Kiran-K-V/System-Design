import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

/**
 * Map, shuffle, reduce with one giant seller (E). A reducer's row of cells is its work.
 * Records with the same key land in one bin, so E fills one bin. Salting splits E across all bins.
 */

const WORKERS = [
  ['A', 'E', 'E', 'B', 'E', 'E'],
  ['E', 'C', 'E', 'E', 'D', 'E'],
  ['E', 'E', 'A', 'B', 'C', 'D'],
];

const rep = (k: string, n: number) => Array(n).fill(k) as string[];

const HOT_BINS = [
  [...rep('A', 2)],
  [...rep('B', 2)],
  [...rep('C', 2), ...rep('E', 10)],
  [...rep('D', 2)],
];
const SALT_BINS = [
  [...rep('A', 2), ...rep('E0', 3)],
  [...rep('B', 2), ...rep('E1', 3)],
  [...rep('C', 2), ...rep('E2', 2)],
  [...rep('D', 2), ...rep('E3', 2)],
];

type Phase = 'map' | 'shuffle' | 'reduce' | 'salt' | 'salted-done';

interface Step {
  caption: string;
  phase: Phase;
}

const STEPS: Step[] = [
  { caption: 'Map. Three workers each hold a slice of the orders. Each order becomes a pair: the seller id and the amount. Here each small square is one such record, tagged with its seller (A to E). Seller E is huge and appears in most records.', phase: 'map' },
  { caption: 'Shuffle. All records with the same seller id must reach the same reducer, because one reducer must see every order of a seller to add them up. A rule picks the reducer from the id. All of E lands on reducer 2, together with seller C.', phase: 'shuffle' },
  { caption: 'Reduce. Each reducer adds up its records. Reducers 0, 1 and 3 finish quickly and then sit idle. Reducer 2 still has a long row of work. The job is done only when the slowest reducer is done. This is data skew: one key gives one task far more work than the rest.', phase: 'reduce' },
  { caption: 'Salting. For the giant seller only, the job adds a random suffix to the id before the shuffle: E0, E1, E2, E3. They count as four different keys, so the shuffle spreads them over all four reducers. The other sellers are untouched.', phase: 'salt' },
  { caption: 'Now every reducer has a similar amount of work and they finish together. A small last step adds up E0 to E3 into one total for E. That step has only four records to read. The job is much faster. Buying more machines would not have helped before, because all of E would still land on one reducer.', phase: 'salted-done' },
];

const W = 720;
const H = 340;
const rowY = (i: number) => 64 + i * 70;

function Token({ cx, cy, t, state }: { cx: number; cy: number; t: string; state: 'normal' | 'hot' | 'done' | 'dim' | 'doneHot' }) {
  const stroke = state === 'hot' ? 'var(--warn)' : state === 'done' || state === 'doneHot' ? 'var(--ok)' : state === 'dim' ? 'var(--muted)' : 'var(--fg)';
  const fill = state === 'hot' ? 'var(--warn)' : state === 'done' || state === 'doneHot' ? 'var(--ok)' : undefined;
  return (
    <g>
      <SketchBox cx={cx} cy={cy} w={22} h={22} r={6} seed={seedOf(`tok-${cx}-${cy}`)} stroke={stroke} fill={fill} />
      <HandText x={cx} y={cy} size={TEXT_SIZES.note} color={state === 'dim' ? 'var(--muted)' : 'var(--fg)'}>
        {t}
      </HandText>
    </g>
  );
}

export default function DataShuffleSkew() {
  return (
    <AnimFrame title="Map, shuffle, reduce with one giant seller" steps={STEPS} interval={5600}>
      {(_, s) => {
        const showBins = s.phase !== 'map';
        const bins = s.phase === 'salt' || s.phase === 'salted-done' ? SALT_BINS : HOT_BINS;
        const reduced = s.phase === 'reduce' || s.phase === 'salted-done';
        const moved = s.phase !== 'map';
        return (
          <SketchSvg width={W} height={H} label="Records move from three map workers through a shuffle into four reducers. One seller fills one reducer until salting spreads it out.">
            <HandText x={10} y={22} size={TEXT_SIZES.heading} anchor="start" color="var(--muted)">
              Map workers
            </HandText>
            <HandText x={376} y={22} size={TEXT_SIZES.heading} color="var(--muted)">
              Reducers
            </HandText>

            {WORKERS.map((tokens, wi) => {
              const cy = 80 + wi * 90;
              return (
                <g key={wi}>
                  <SketchBox cx={60} cy={cy} w={100} h={68} r={8} seed={seedOf(`worker-${wi}`)} dashed={moved} stroke={moved ? 'var(--muted)' : 'var(--fg)'} />
                  {tokens.map((t, ti) => (
                    <Token key={ti} cx={30 + (ti % 3) * 28} cy={cy - 14 + Math.floor(ti / 3) * 28} t={t} state={moved ? 'dim' : t === 'E' ? 'hot' : 'normal'} />
                  ))}
                </g>
              );
            })}

            <SketchArrow points={[[116, 170], [204, 170]]} head="end" stroke={s.phase === 'shuffle' || s.phase === 'salt' ? 'var(--accent)' : 'var(--muted)'} strokeWidth={s.phase === 'shuffle' || s.phase === 'salt' ? 2.2 : 1.4} seed={seedOf('shuffle-arrow')} />
            <HandText x={160} y={150} size={TEXT_SIZES.note} color="var(--muted)">
              shuffle
            </HandText>

            {bins.map((cells, bi) => {
              const cy = rowY(bi);
              const longest = s.phase === 'reduce' && bi === 2;
              const status = !showBins ? 'waiting' : !reduced ? 'waiting' : longest ? 'still running' : 'done';
              const statusColor = longest ? 'var(--warn)' : status === 'done' ? 'var(--ok)' : 'var(--muted)';
              return (
                <g key={bi}>
                  <SketchBox cx={376} cy={cy} w={316} h={40} r={8} seed={seedOf(`bin-${bi}`)} dashed={!showBins} stroke={showBins ? 'var(--fg)' : 'var(--muted)'} />
                  {showBins &&
                    cells.map((t, ci) => {
                      const hot = t.startsWith('E');
                      const state = reduced && !longest ? (hot ? 'doneHot' : 'done') : hot ? 'hot' : 'normal';
                      return <Token key={ci} cx={232 + ci * 26} cy={cy} t={t} state={state} />;
                    })}
                  <HandText x={546} y={cy - 9} size={TEXT_SIZES.label} anchor="start">
                    {`Reducer ${bi}`}
                  </HandText>
                  <HandText x={546} y={cy + 12} size={TEXT_SIZES.note} anchor="start" color={statusColor}>
                    {status}
                  </HandText>
                </g>
              );
            })}

            {s.phase === 'salted-done' && (
              <HandText x={376} y={332} size={TEXT_SIZES.note} color="var(--muted)">
                last step: add E0 to E3 into one total for E
              </HandText>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
