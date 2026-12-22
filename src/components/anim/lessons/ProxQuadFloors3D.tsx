import { useMemo } from 'react';
import * as THREE from 'three';
import AnimFrame from '../AnimFrame';
import Stage3D from '../three/Stage3D';
import { Cube, type Vec3 } from '../three/blocks';
import { Dot, Links, Tag } from '../three/extras';
import { usePalette, type Palette } from '../three/theme';

/**
 * A quadtree drawn as terraces. The root square is the ground slab, and the four children of a cell stand on top of it.
 * So a crowded place grows into a tower of small cells and an empty corner stays low, with every leaf in plain view.
 * A radius search climbs only into cells that touch the circle. The tree is built for real from the points below,
 * with a capacity of 4.
 */

type P2 = [number, number];
const CAP = 4;
const MAX_DEPTH = 4;
const HALF = 3; // the root square spans -3 to 3

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const POINTS: P2[] = (() => {
  const r = rng(42);
  const out: P2[] = [];
  // A dense downtown cluster.
  for (let i = 0; i < 20; i++) out.push([1.1 + (r() - 0.5) * 1.5 * (0.4 + r()), -0.9 + (r() - 0.5) * 1.5 * (0.4 + r())]);
  // A thin spread elsewhere.
  for (let i = 0; i < 9; i++) out.push([(r() - 0.5) * 5.6, (r() - 0.5) * 5.6]);
  return out;
})();

interface Cell {
  x: number;
  y: number;
  size: number;
  depth: number;
  pts: number[];
  leaf: boolean;
  path: string;
}
const CELLS: Cell[] = [];
function build(x: number, y: number, size: number, depth: number, pts: number[], path: string) {
  const leaf = pts.length <= CAP || depth === MAX_DEPTH;
  CELLS.push({ x, y, size, depth, pts, leaf, path });
  if (leaf) return;
  const h = size / 2;
  const quads: [number, number][] = [
    [x - h / 2, y + h / 2],
    [x + h / 2, y + h / 2],
    [x - h / 2, y - h / 2],
    [x + h / 2, y - h / 2],
  ];
  quads.forEach(([qx, qy], i) => {
    const inside = pts.filter((k) => Math.abs(POINTS[k][0] - qx) <= h / 2 && Math.abs(POINTS[k][1] - qy) <= h / 2);
    // A point on a shared border goes to the first quadrant that claims it.
    const claimed = new Set(CELLS.filter((c) => c.depth === depth + 1 && c.path.startsWith(path)).flatMap((c) => c.pts));
    build(qx, qy, h, depth + 1, inside.filter((k) => !claimed.has(k)), path + i);
  });
}
build(0, 0, HALF * 2, 0, POINTS.map((_, i) => i), 'r');
const DEPTH = Math.max(...CELLS.map((c) => c.depth));

const Q: P2 = [1.5, -0.3];
const RADIUS = 0.5;
const touches = (c: Cell) => {
  const dx = Math.max(Math.abs(Q[0] - c.x) - c.size / 2, 0);
  const dy = Math.max(Math.abs(Q[1] - c.y) - c.size / 2, 0);
  return dx * dx + dy * dy <= RADIUS * RADIUS;
};
/** Cells the search opens: a cell is opened only if its parent was opened and it touches the circle. */
const OPENED = new Set(CELLS.filter((c) => touches(c) && CELLS.filter((a) => c.path.startsWith(a.path)).every(touches)).map((c) => c.path));
const CANDIDATES = new Set(CELLS.filter((c) => c.leaf && OPENED.has(c.path)).flatMap((c) => c.pts));
const near = (k: number) => Math.hypot(POINTS[k][0] - Q[0], POINTS[k][1] - Q[1]) <= RADIUS;
const HITS = [...CANDIDATES].filter(near);
/** Depth of the leaf cell that holds each place. */
const LEAF_DEPTH = POINTS.map((_, k) => CELLS.find((c) => c.leaf && c.pts.includes(k))!.depth);
/** Depths where the search reaches a leaf. The circle is drawn on the roof of each. */
const SEARCH_DEPTHS = [...new Set(CELLS.filter((c) => c.leaf && OPENED.has(c.path)).map((c) => c.depth))];

const LEVEL = 0.5; // height of one terrace
/** Height of the roof of a cell at this depth. */
const roof = (depth: number) => (depth + 1) * LEVEL;
const at = ([x, y]: P2, height: number): Vec3 => [x, height, -y];

interface Step {
  caption: string;
  /** Deepest level shown. */
  shown: number;
  search: boolean;
  filter: boolean;
  focus: Vec3;
  distance: number;
  view: [number, number];
}

const steps: Step[] = [
  {
    caption: `A quadtree starts as one cell. This one holds all ${POINTS.length} places. The capacity is ${CAP}, so it must split. Most places sit in one dense downtown, and a few are spread out.`,
    shown: 0,
    search: false,
    filter: false,
    focus: [0, 0.2, 0],
    distance: 12,
    view: [0.8, -0.45],
  },
  {
    caption: `It splits into four equal quadrants, drawn one step up. A quadrant with ${CAP} places or fewer is done: it becomes a leaf and stops. The quadrant with the downtown is still too full.`,
    shown: 1,
    search: false,
    filter: false,
    focus: [0, 0.4, 0],
    distance: 12,
    view: [0.75, -0.45],
  },
  {
    caption: `Only full cells keep splitting, and each split adds a step. The downtown grows into a tower ${DEPTH} splits high, made of small cells. The empty corners stay low and wide. The cells follow the data, which a fixed geohash grid cannot do.`,
    shown: DEPTH,
    search: false,
    filter: false,
    focus: [0, 0.8, 0],
    distance: 12,
    view: [0.6, -0.5],
  },
  {
    caption: `A search for places within the circle. Start at the bottom cell and open only the cells that touch the circle. Every other branch is skipped, with its places never read. ${OPENED.size} of ${CELLS.length} cells are opened.`,
    shown: DEPTH,
    search: true,
    filter: false,
    focus: [0.5, 1, 0.4],
    distance: 10,
    view: [0.75, -0.45],
  },
  {
    caption: `The leaf cells reached hold ${CANDIDATES.size} candidate places. The cells are squares and the search is a circle, so check the true distance of each. ${HITS.length} are inside. The rest are dropped.`,
    shown: DEPTH,
    search: true,
    filter: true,
    focus: [Q[0], 1.8, -Q[1]],
    distance: 7,
    view: [1.55, 0],
  },
];

export default function ProxQuadFloors3D() {
  const p = usePalette();
  return (
    <AnimFrame title="A quadtree as terraces: split where it is crowded" steps={steps} interval={6000}>
      {(_, s) => <Scene step={s} p={p} />}
    </AnimFrame>
  );
}

function ring(height: number): [Vec3, Vec3][] {
  const n = 64;
  const on = (i: number) => at([Q[0] + Math.cos((i / n) * Math.PI * 2) * RADIUS, Q[1] + Math.sin((i / n) * Math.PI * 2) * RADIUS], height);
  return Array.from({ length: n }, (_, i) => [on(i), on(i + 1)]);
}
const RINGS = SEARCH_DEPTHS.map((d) => ring(roof(d) + 0.03));

function Scene({ step, p }: { step: Step; p: Palette }) {
  const tones = useMemo(() => {
    const mix = (color: string, share: number) => `#${new THREE.Color(p.surface).lerp(new THREE.Color(color), share).getHexString()}`;
    return { full: mix(p.fg, 0.1), leaf: mix(p.ok, 0.7), opened: mix(p.accent, 0.6), skipped: mix(p.fg, 0.04) };
  }, [p]);

  const legend = [
    ...(step.search ? [{ label: 'Opened by the search', color: p.accent }, { label: 'Skipped cell' }] : [{ label: 'Cell too full: it splits', color: p.muted }, { label: `Leaf cell (${CAP} places or fewer)`, color: p.ok }]),
    ...(step.filter ? [{ label: 'Inside the circle', color: p.ok }, { label: 'Outside the circle', color: p.bad }] : [{ label: 'Place', color: p.fg }]),
  ];

  return (
    <Stage3D
      label="Terraces of square cells. Each split stands one step higher than its parent, so the crowded downtown is a tower of small cells and the empty corners are low and wide. A circle marks a radius search."
      distance={step.distance}
      focus={step.focus}
      view={step.view}
      legend={legend}
      angle={steps[0].view}
      ground={-0.05}
      groundSize={14}
    >
      {CELLS.map((c) => {
        const on = c.depth <= step.shown;
        const opened = step.search && OPENED.has(c.path);
        // A hidden cell waits as a thin sheet on its parent's roof, so a split rises out of it.
        const height = on ? LEVEL : 0.001;
        return (
          <Cube
            key={c.path}
            pos={[c.x, c.depth * LEVEL + height / 2, -c.y]}
            size={[c.size - 0.05, height, c.size - 0.05]}
            color={step.search ? (opened ? tones.opened : tones.skipped) : c.leaf ? tones.leaf : tones.full}
            face={on ? 1 : 0}
            edge={on ? 0.55 : 0}
            edgeColor={p.fg}
            hint={`Depth ${c.depth}: ${c.pts.length} place${c.pts.length === 1 ? '' : 's'}${c.leaf ? '. Leaf: no split needed.' : `, over capacity ${CAP}, so it split.`}`}
          />
        );
      })}

      {POINTS.map((pt, k) => {
        const inside = near(k);
        const candidate = CANDIDATES.has(k);
        const color = step.filter && candidate ? (inside ? p.ok : p.bad) : step.search && !candidate ? p.muted : p.fg;
        return (
          <Dot
            key={k}
            pos={at(pt, roof(Math.min(LEAF_DEPTH[k], step.shown)) + 0.06)}
            color={color}
            r={step.filter && candidate ? 0.075 : 0.06}
            hint={!step.filter || !candidate ? 'A place.' : inside ? 'Inside the circle: a result.' : 'In an opened cell, but outside the circle: dropped.'}
          />
        );
      })}

      {RINGS.map((segments, i) => (
        <Links key={i} segments={segments} color={p.fg} opacity={step.search ? 1 : 0} width={3} />
      ))}
      <Links segments={[[at(Q, roof(0)), at(Q, roof(DEPTH) + 0.7)]]} color={p.fg} opacity={step.search && !step.filter ? 0.9 : 0} width={2} />
      <Tag position={at(Q, roof(DEPTH) + 0.85)} text="search here" show={step.search && !step.filter} />
      <Tag position={at([1.1, -0.9], roof(Math.min(step.shown, DEPTH)) + 0.6)} text="downtown" show={!step.search} />
      <Tag position={at([-1.5, 1.5], roof(1) + 0.4)} text="almost empty: stays low" show={step.shown === DEPTH && !step.search} />
    </Stage3D>
  );
}
