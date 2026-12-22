import { memo } from 'react';
import { HandText, SketchBox, SketchSvg, seedOf } from '../sketch';
import { BOX_H, CELL_H, cellWidth, layout, MOVE_MS, NARROW, usedCells, victim, WIDE, type Geometry, type Layout, type Mark, type Progress, type Spot, type World } from './prefixSim.ts';

const STRIP_Y = 48;
const STRIP_LINE = 36;
/** Room for the arrow between the prompt and the answer. */
const ARROW_W = 24;

const soft = (tone: string, pct = 24) => `color-mix(in srgb, ${tone} ${pct}%, var(--bg))`;
const TONE: Record<Mark, string> = { reused: 'var(--ok)', computed: 'var(--accent)', answer: 'var(--fg)' };
const ease = (p: number) => {
  const k = Math.min(1, Math.max(0, p));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const f = (n: number) => +n.toFixed(1);

/** One token. `part` below 1 is the GPU at work on it. Reused tokens and tokens without a mark have no bar. */
const Token = memo(function Token({ x, y, w, word, mark, part = 1 }: Spot & { word: string; mark?: Mark; part?: number }) {
  const tone = mark ? TONE[mark] : 'var(--muted)';
  const bar = mark && mark !== 'reused';
  return (
    <g>
      <rect x={x + 1.5} y={y - CELL_H / 2 + 1} width={w - 3} height={CELL_H - 2} rx={6} fill={mark ? soft(tone, part < 1 ? 10 : 24) : 'var(--bg)'} stroke={tone} strokeWidth={mark ? 1.8 : 1.2} strokeDasharray={mark ? undefined : '4 4'} />
      <HandText x={x + w / 2} y={y + (bar ? -2 : 1)} size={16} color={mark ? 'var(--fg)' : 'var(--muted)'}>
        {word}
      </HandText>
      {bar && (
        <>
          <rect x={x + 5} y={y + CELL_H / 2 - 7} width={w - 10} height={4} rx={2} fill={soft(tone, 30)} />
          <rect x={x + 5} y={y + CELL_H / 2 - 7} width={f((w - 10) * part)} height={4} rx={2} fill={tone} />
        </>
      )}
    </g>
  );
});

/** The mark of the token that the GPU computes now. */
const activeMark = (p: Progress): Mark => (p.marks.length < p.request.prompt ? 'computed' : 'answer');
const progress = (w: World) => (w.run ? (w.t - w.run.from) / (w.run.at - w.run.from) : 0);

/** A request as a row of tokens, wrapped to the width. The answer shows only when the GPU writes it. */
function Row({ w, p, g, y }: { w: World; p: Progress; g: Geometry; y: number }) {
  const left = g.narrow ? 8 : g.left;
  const { id, words, prompt } = p.request;
  const phase = p === w.run ? w.run.phase : null;
  const done = p.marks.length;
  let x = left;
  let line = 0;
  return words.map((word, i) => {
    const width = cellWidth(word);
    const lead = i === prompt ? ARROW_W : 0;
    if (x + lead + width > g.width - 4) {
      x = left;
      line++;
    }
    const at = { x: x + lead, y: y + line * STRIP_LINE, w: width };
    x += lead + width;
    const computing = i === done && phase?.kind === 'compute';
    if (i >= prompt && i >= done && !computing) return null;
    return (
      <g key={`${id}-${i}`}>
        {lead > 0 && <path d={`M${at.x - 19} ${at.y} h13 m-5 -5 l5 5 l-5 5`} fill="none" stroke="var(--fg)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />}
        <Token {...at} word={word} mark={computing ? activeMark(p) : p.marks[i]} part={computing ? progress(w) : 1} />
        {i === done && phase?.kind === 'match' && <Ring {...at} />}
      </g>
    );
  });
}

const Ring = ({ x, y, w }: Spot) => <rect x={f(x)} y={f(y - CELL_H / 2 - 1)} width={f(w)} height={CELL_H + 2} rx={8} fill="none" stroke="var(--ok)" strokeWidth={3} />;

function Counts({ p, g }: { p: Progress; g: Geometry }) {
  const gap = g.narrow ? 106 : 118;
  const x0 = g.width - gap - (g.narrow ? 120 : 126);
  return (['reused', 'computed'] as const).map((mark, i) => {
    const x = x0 + i * gap;
    return (
      <g key={mark}>
        <rect x={x} y={7} width={18} height={18} rx={4} fill={soft(TONE[mark])} stroke={TONE[mark]} strokeWidth={1.8} />
        {mark === 'computed' && <rect x={x + 3} y={19} width={12} height={3} rx={1.5} fill={TONE[mark]} />}
        <HandText x={x + 25} y={17} size={16} anchor="start">
          {`${mark} ${p.marks.filter((m) => m === mark).length}`}
        </HandText>
      </g>
    );
  });
}

function Strip({ w, g }: { w: World; g: Geometry }) {
  const p = w.run ?? w.history[w.history.length - 1];
  const left = g.narrow ? 8 : g.left;
  const k = w.run?.phase.kind === 'arrive' ? ease(progress(w)) : 1;
  return (
    <g>
      <HandText x={left} y={17} size={18} anchor="start" color={p ? 'var(--fg)' : 'var(--muted)'}>
        {p ? 'Request' : 'No request yet'}
      </HandText>
      {w.queue.length > 0 && (
        <HandText x={left + 74} y={17} size={14} anchor="start" color="var(--warn)">
          {`+${w.queue.length} waiting`}
        </HandText>
      )}
      {p && <Counts p={p} g={g} />}
      {p && (
        <g opacity={f(mix(0.3, 1, k))} transform={`translate(${f((1 - k) * 40)} 0)`}>
          <Row w={w} p={p} g={g} y={STRIP_Y} />
        </g>
      )}
    </g>
  );
}

function Meter({ w, g }: { w: World; g: Geometry }) {
  const y = g.top + g.height + 22;
  const used = usedCells(w.tree);
  const step = g.narrow ? 10.5 : 14;
  const x0 = g.narrow ? g.width - 6 - w.capacity * step : g.left + 130;
  const old = used - (w.run?.added ?? 0);
  const full = used >= w.capacity;
  return (
    <g>
      <HandText x={g.narrow ? 8 : g.left} y={y} size={16} anchor="start" color={full ? 'var(--warn)' : 'var(--fg)'}>
        {`Memory ${used} / ${w.capacity}`}
      </HandText>
      {Array.from({ length: w.capacity }, (_, i) => (
        <rect key={i} x={x0 + i * step} y={y - 7} width={step - 2.5} height={14} rx={2} fill={i >= used ? 'none' : i >= old ? 'var(--accent)' : full ? 'var(--warn)' : 'var(--muted)'} stroke={i >= used ? 'var(--muted)' : 'none'} strokeWidth={1} />
      ))}
    </g>
  );
}

const NodeBox = memo(function NodeBox({ w, h, seed, tone, strong }: { w: number; h: number; seed: number; tone: string; strong: boolean }) {
  return <SketchBox cx={w / 2} cy={(h - BOX_H) / 2} w={w + 4} h={h} r={8} seed={seed} stroke={tone} strokeWidth={strong ? 2.2 : 1.4} dashed={strong} fill="var(--surface)" />;
});

/** The tree on its way from the old shape to the new one. */
function shapes(w: World, g: Geometry) {
  const next = layout(w.tree, g);
  // Time stands exactly on the change only when the reader steps with "Next event". Then show the new shape at once.
  const k = w.t === w.changedAt ? 1 : ease((w.t - w.changedAt) / MOVE_MS);
  const prev = k < 1 ? layout(w.before, g) : null;
  const fallback = prev?.cells.size ? prev.root : next.root;
  const root = { x: next.root.x, y: f(mix(fallback.y, next.root.y, k)) };
  const at = (id: number): Spot => {
    const to = next.cells.get(id)!;
    if (!prev) return to;
    let from: Spot | undefined = prev.cells.get(id);
    if (!from) {
      // A new cell moves with the older cells of its node, so it never sits outside its box.
      const mate = [...next.cells].find(([other, c]) => c.node === to.node && prev.cells.has(other));
      if (!mate) return to;
      const old = prev.cells.get(mate[0])!;
      from = { x: old.x + to.x - mate[1].x, y: old.y + to.y - mate[1].y, w: to.w };
    }
    return { x: f(mix(from.x, to.x, k)), y: f(mix(from.y, to.y, k)), w: to.w };
  };
  return { next, prev, k, root, at };
}

function Links({ l, root, at, walked, born }: { l: Layout; root: { x: number; y: number }; at: (id: number) => Spot; walked: Set<number>; born: (id: number) => number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {l.links.map(({ from, to, inline }) => {
        const end = at(to);
        const p = from === null ? null : at(from);
        let d: string;
        if (!inline) {
          const x = p ? p.x + 9 : root.x;
          const y = p ? p.y + CELL_H / 2 + 2 : root.y;
          d = `M${x} ${y} L${x} ${end.y} L${end.x - 2} ${end.y}`;
        } else {
          const x = p ? p.x + p.w + 2 : root.x;
          const y = p ? p.y : root.y;
          const mid = (x + end.x - 2) / 2;
          d = `M${x} ${y} C${mid} ${y} ${mid} ${end.y} ${end.x - 2} ${end.y}`;
        }
        const on = walked.has(to);
        return <path key={to} d={d} opacity={born(to)} stroke={on ? 'var(--fg)' : 'var(--muted)'} strokeWidth={on ? 2.6 : 1.6} />;
      })}
      <circle cx={root.x} cy={root.y} r={6} fill="var(--fg)" />
    </g>
  );
}

function Tree({ w, g }: { w: World; g: Geometry }) {
  const { next, prev, k, root, at } = shapes(w, g);
  const r = w.run;
  const p = r?.phase;
  // The marks of the last request stay until the next one has arrived, so the result can be read.
  const arriving = p?.kind === 'arrive';
  const source = r && !arriving ? r : w.history[w.history.length - 1];
  const markOpacity = arriving ? f(1 - ease(progress(w))) : 1;
  const marks = new Map<number, Mark>();
  source?.cells.forEach((id, i) => id !== null && marks.set(id, source.marks[i]));
  const walked = new Set(marks.keys());
  if (p?.kind === 'compute' && p.cell !== null) walked.add(p.cell);
  const going = p?.kind === 'evict' ? p.node : null;
  const oldest = going === null && usedCells(w.tree) >= w.capacity - 4 ? victim(w)?.id : undefined;
  const words = new Map([...w.tree, ...(prev ? w.before : [])].flatMap((n) => n.cells.map((c) => [c.id, c.word] as const)));
  // A new branch shows up after the others have made room. A new cell of a branch that exists is there at once.
  const oldNodes = new Set(prev && w.before.map((n) => n.id));
  const born = (id: number) => (prev && !prev.cells.has(id) && !oldNodes.has(next.cells.get(id)!.node) ? f(ease(k * 2 - 1)) : 1);
  const tagOf = (node: number) => (node === going ? { text: '\u2715 remove', tone: 'var(--bad)' } : node === oldest ? { text: 'oldest', tone: 'var(--warn)' } : null);
  const cut = p?.kind === 'split' ? next.boxes.find((b) => b.node === p.node) : undefined;
  return (
    <g>
      <Links l={next} root={root} at={at} walked={arriving ? new Set() : walked} born={born} />
      {!next.cells.size && !prev?.cells.size && (
        <HandText x={root.x + 18} y={root.y + 1} size={18} anchor="start" color="var(--muted)">
          The tree is empty. This is its root.
        </HandText>
      )}
      {next.boxes.map((b) => {
        const spot = at(b.first);
        const tag = tagOf(b.node);
        return (
          <g key={b.node} transform={`translate(${spot.x} ${spot.y})`} opacity={born(b.first)}>
            <NodeBox w={b.w} h={b.h} seed={seedOf(`prefix-${b.node}`)} tone={tag?.tone ?? 'var(--muted)'} strong={!!tag} />
          </g>
        );
      })}
      {[...next.cells].map(([id, c]) => {
        const s = at(id);
        const forming = p?.kind === 'compute' && p.cell === id;
        const mark = forming ? activeMark(r!) : marks.get(id);
        const first = next.boxes.find((b) => b.node === c.node)!.x === c.x;
        return (
          <g key={id} opacity={born(id)}>
            {!first && <line x1={s.x} x2={s.x} y1={s.y - 8} y2={s.y + 8} stroke="var(--border)" />}
            {(!mark || markOpacity < 1) && (
              <HandText x={f(s.x + s.w / 2)} y={s.y + 1} size={16}>
                {words.get(id)!}
              </HandText>
            )}
            {mark && (
              <g opacity={markOpacity}>
                <Token {...s} word={words.get(id)!} mark={mark} part={forming ? progress(w) : 1} />
              </g>
            )}
          </g>
        );
      })}
      {/* Removed cells drop off to the right and are gone before the others close the gap. */}
      {prev &&
        [...prev.cells]
          .filter(([id]) => !next.cells.has(id))
          .map(([id, c]) => (
            <g key={id} opacity={f(1 - ease(k * 2))} transform={`translate(${f(k * 40)} 0)`}>
              <rect x={c.x + 1.5} y={c.y - CELL_H / 2 + 1} width={c.w - 3} height={CELL_H - 2} rx={6} fill={soft('var(--bad)')} stroke="var(--bad)" strokeDasharray="4 4" />
              <HandText x={c.x + c.w / 2} y={c.y + 1} size={16}>
                {words.get(id)!}
              </HandText>
            </g>
          ))}
      {next.boxes.map((b) => {
        const tag = tagOf(b.node);
        const to = next.tags.get(b.node);
        if (!tag || !to) return null;
        const s = at(b.first);
        return (
          <HandText key={b.node} x={f(to.x + s.x - b.x)} y={f(to.y + s.y - b.y + 1)} size={14} anchor="start" color={tag.tone}>
            {tag.text}
          </HandText>
        );
      })}
      {cut && <Cut g={g} at={at(cut.first)} width={cut.w} />}
      {p?.kind === 'match' && <Walker w={w} at={at} root={root} cell={w.tree.find((n) => n.id === p.node)!.cells[p.offset].id} />}
    </g>
  );
}

/** Marks the point where a node was just cut in two. Narrow: the two parts are on two rows, so a word is enough. */
function Cut({ g, at, width }: { g: Geometry; at: Spot; width: number }) {
  if (g.narrow)
    return (
      <HandText x={Math.min(at.x + width + 10, g.width - 40)} y={at.y + 1} size={16} anchor="start" color="var(--warn)">
        split
      </HandText>
    );
  const x = at.x - 9;
  return (
    <g>
      <line x1={x} x2={x} y1={at.y - 22} y2={at.y + 22} stroke="var(--warn)" strokeWidth={2.2} strokeDasharray="5 4" />
      <HandText x={x} y={at.y - 30} size={16} color="var(--warn)">
        split
      </HandText>
    </g>
  );
}

/** The request on its walk: a ring that goes along the branch, cell by cell, from the root. */
function Walker({ w, at, root, cell }: { w: World; at: (id: number) => Spot; root: { x: number; y: number }; cell: number }) {
  const to = at(cell);
  const last = w.run!.cells[w.run!.cells.length - 1];
  const from = typeof last === 'number' ? at(last) : { x: root.x - 8, y: root.y, w: 16 };
  // The ring rests on each cell for a moment, so the eye can follow it.
  const k = ease(progress(w) * 1.5);
  return <Ring x={mix(from.x, to.x, k)} y={mix(from.y, to.y, k)} w={mix(from.w, to.w, k)} />;
}

/** Without a cache there is no tree. The request before stays on screen, faded, to compare. */
function NoTree({ w, g }: { w: World; g: Geometry }) {
  const before = w.history[w.history.length - (w.run ? 1 : 2)];
  const mid = g.top + g.height / 2;
  return (
    <g>
      {before && (
        <>
          <HandText x={g.narrow ? 8 : g.left} y={g.top + 14} size={16} anchor="start" color="var(--muted)">
            Request before, thrown away
          </HandText>
          <g opacity={0.6}>
            <Row w={w} p={before} g={g} y={g.top + 45} />
          </g>
        </>
      )}
      <HandText x={g.width / 2} y={mid + (before ? 40 : 0)} size={18} color="var(--muted)">
        {g.narrow ? 'No memory for past work.\nThe server forgets each request.' : 'No memory for past work. The server forgets each request.'}
      </HandText>
    </g>
  );
}

/** Draws one moment of the tree. It holds no state of its own. */
export default function PrefixView({ w, narrow }: { w: World; narrow: boolean }) {
  const g = narrow ? NARROW : WIDE;
  return (
    <SketchSvg width={g.width} height={g.top + g.height + 38} label="A request as a row of tokens, and under it the tree of token cells that the server keeps">
      <Strip w={w} g={g} />
      {w.keep ? (
        <>
          <Tree w={w} g={g} />
          <Meter w={w} g={g} />
        </>
      ) : (
        <NoTree w={w} g={g} />
      )}
    </SketchSvg>
  );
}
