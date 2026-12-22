import { TOY_ENTRY, TOY_LEVELS, TOY_POINTS, TOY_Q, buildLayers, exactKnn, l2 } from './vecMath.ts';

/** The route the 3D scene walks. It comes from the toy graph in vecMath.ts, so it matches the 2D walk-through. */

export const LAYERS = buildLayers(TOY_POINTS, TOY_LEVELS, 2, 3);
export const TRUE_NN = exactKnn(TOY_POINTS, TOY_Q, 1)[0];
export const toQuery = (i: number) => l2(TOY_POINTS[i], TOY_Q);
export const onLayer = (l: number) => TOY_POINTS.map((_, i) => i).filter((i) => TOY_LEVELS[i] >= l);

/** One place the search stands. Two stops in a row with the same node are a drop to the floor below. */
export interface Stop {
  node: number;
  layer: number;
  /** Distance from the query to the best point found up to this stop. */
  reach: number;
}

/** Plain greedy walk on one layer: hop to the closest neighbor while it is closer than where you stand. */
function greedy(layer: number, start: number): number[] {
  const path = [start];
  for (;;) {
    const here = path[path.length - 1];
    const next = LAYERS[layer][here].reduce((b, n) => (toQuery(n) < toQuery(b) ? n : b), here);
    if (next === here) return path;
    path.push(next);
  }
}

function buildRoute() {
  const visits: { node: number; layer: number }[] = [];
  let node = TOY_ENTRY;
  for (let layer = LAYERS.length - 1; layer >= 0; layer--) {
    const path = greedy(layer, node);
    visits.push(...path.map((n) => ({ node: n, layer })));
    node = path[path.length - 1];
  }
  const stuck = visits.length - 1;
  const rescue = LAYERS[0][node].filter((n) => LAYERS[0][n].includes(TRUE_NN)).sort((a, b) => toQuery(a) - toQuery(b))[0];
  visits.push({ node: rescue, layer: 0 }, { node: TRUE_NN, layer: 0 });
  let reach = Infinity;
  const stops: Stop[] = visits.map((v) => ({ ...v, reach: (reach = Math.min(reach, toQuery(v.node))) }));
  return { stops, stuck };
}

const route = buildRoute();
export const STOPS = route.stops;
/** Index of the stop where the plain greedy walk ends. */
export const STUCK_AT = route.stuck;
export const FIRST_STOP = [0, 1, 2].map((l) => STOPS.findIndex((s) => s.layer === l));
/** The three candidates that efSearch = 3 holds when the greedy walk is stuck, nearest first. */
export const KEPT = [...new Set(STOPS.slice(FIRST_STOP[0], STUCK_AT + 1).flatMap((s) => [s.node, ...LAYERS[0][s.node]]))].sort((a, b) => toQuery(a) - toQuery(b)).slice(0, 3);
