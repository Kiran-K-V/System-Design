import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import AnimFrame from '../AnimFrame';
import Stage3D from '../three/Stage3D';
import { Cube, type Vec3 } from '../three/blocks';
import { Dot, Links, Tag } from '../three/extras';
import { TOON_GRADIENT, useInk, useWake } from '../three/ink';
import { MAX_DT, usePalette, useReducedMotion, type Palette } from '../three/theme';
import { TOY_ENTRY, TOY_LEVELS, TOY_POINTS, TOY_Q } from './vecMath';
import { FIRST_STOP, KEPT, LAYERS, STOPS, STUCK_AT, TRUE_NN, onLayer, toQuery } from './vecRoute';

/**
 * The HNSW toy from VecHnsw as three card floors. A ball walks the search route. A disc around the query has the
 * distance of the best point so far as its radius, so a hop is good exactly when it lands inside the disc.
 */

const ALL = [0, 1, 2];
const FLOOR_Y = [-2.3, 0, 2.3];
/** One scale for both axes, so the disc is a true circle in the data. */
const SCALE = 0.056;
const SLAB: [number, number] = [5.9, 5];
const LIFT = 0.1;
const at = ([x, y]: number[], layer: number, lift = LIFT): Vec3 => [(x - 48.5) * SCALE, FLOOR_Y[layer] + lift, (56.5 - y) * SCALE];
const point = (i: number, layer: number, lift = LIFT) => at(TOY_POINTS[i], layer, lift);
const raise = ([x, y, z]: Vec3, by: number): Vec3 => [x, y + by, z];
/** Label spot in front of a point on the bottom floor, clear of the query beside it. */
const below = (i: number): Vec3 => {
  const [x, y, z] = point(i, 0);
  return [x + 0.1, y, z + 0.5];
};

const EDGES = ALL.map((l) => onLayer(l).flatMap((a) => LAYERS[l][a].filter((b) => b > a).map((b): [Vec3, Vec3] => [point(a, l), point(b, l)])));
const PILLARS = onLayer(1).flatMap((i) => ALL.slice(0, TOY_LEVELS[i]).map((l): [Vec3, Vec3] => [point(i, l + 1), point(i, l)]));
const BEAM: [Vec3, Vec3][] = [[at(TOY_Q, 0), at(TOY_Q, 2, 0.8)]];
const STOP_POS = STOPS.map((s) => point(s.node, s.layer));

interface Step {
  caption: string;
  /** The floor the step is about. Null shows the whole stack. */
  floor: number | null;
  /** The ball walks from the first stop to the second when the step opens. Null hides the ball. */
  walk: [number, number] | null;
  /** Seconds for one hop, with the pause before it. */
  pace: number;
  /** `kept` marks the efSearch candidate list. `missed` marks the nearest point that the walk cannot see. */
  mark?: 'kept' | 'missed';
  distance: number;
  focus: Vec3;
  view: [number, number];
}

const LAST = STOPS.length - 1;
const names = (from: number, to: number) => STOPS.slice(from, to + 1).map((s) => s.node).join(' → ');
const topEnd = STOPS[FIRST_STOP[1]].node;
const midEnd = STOPS[FIRST_STOP[0]].node;
const stuck = STOPS[STUCK_AT].node;
const rescue = STOPS[STUCK_AT + 1].node;

const OVERVIEW = { floor: null, distance: 13.6, focus: [0, -0.1, 0] as Vec3, view: [0.4, -0.5] as [number, number] };

const steps: Step[] = [
  {
    ...OVERVIEW,
    caption: `One graph, drawn as three floors. The bottom floor holds all ${onLayer(0).length} points. Floor 1 holds ${onLayer(1).length} of them, and the top floor holds ${onLayer(2).length}. A thin pillar joins the copies of one point. The query is at the same spot on every floor. Which point is nearest to it?`,
    walk: null,
    pace: 1,
  },
  {
    caption: `Start on the top floor, at the entry point ${TOY_ENTRY}. The shaded disc covers every spot that is closer to the query than the best point so far. The linked neighbor ${topEnd} is inside the disc, so the search hops there and the disc shrinks. With so few points, one hop covers a long distance.`,
    floor: 2,
    walk: [0, FIRST_STOP[1] - 1],
    pace: 1.8,
    distance: 9.6,
    focus: [0, FLOOR_Y[2], 0],
    view: [0.8, -0.35],
  },
  {
    caption: `Nothing on the top floor is closer, so the search drops down the pillar of point ${topEnd}. Floor 1 has more points and shorter links. The search compares the linked neighbors ${LAYERS[1][topEnd].join(', ')} and takes the closest one, ${midEnd}.`,
    floor: 1,
    walk: [FIRST_STOP[1] - 1, FIRST_STOP[0] - 1],
    pace: 1.5,
    distance: 9.6,
    focus: [0, FLOOR_Y[1], 0],
    view: [0.8, -0.35],
  },
  {
    caption: `Drop again, to the floor that holds every point. The hops are short now: ${names(FIRST_STOP[0], STUCK_AT)}. The long jumps on the upper floors already brought the search to the right area.`,
    floor: 0,
    walk: [FIRST_STOP[0] - 1, STUCK_AT],
    pace: 1.3,
    distance: 9.6,
    focus: [0, FLOOR_Y[0], 0],
    view: [0.8, -0.35],
  },
  {
    caption: `A dead end. Point ${stuck} links to ${LAYERS[0][stuck].join(', ')}, and all of them are outside the disc. A plain greedy walk stops here and returns ${stuck}. But point ${TRUE_NN} is inside the disc. It is closer, and ${stuck} has no link to it.`,
    floor: 0,
    walk: [STUCK_AT, STUCK_AT],
    pace: 1,
    mark: 'missed',
    distance: 7.2,
    focus: [-0.75, FLOOR_Y[0], 1.35],
    view: [0.95, -0.25],
  },
  {
    caption: `With efSearch = 3 the search keeps the best three points it has seen: ${KEPT.join(', ')}. It also looks at the links of ${rescue}, although ${rescue} is not the best. One of those links leads to ${TRUE_NN}, the true nearest point.`,
    floor: 0,
    walk: [STUCK_AT, LAST],
    pace: 1.7,
    mark: 'kept',
    distance: 7.2,
    focus: [-0.75, FLOOR_Y[0], 1.35],
    view: [0.95, -0.25],
  },
  {
    ...OVERVIEW,
    caption: `The whole route: long jumps at the top, short steps at the bottom. With M = 16 each floor holds about one sixteenth of the floor below, so a million points need only about five floors. Each floor adds a few hops. That is why search cost grows slowly as the data grows.`,
    walk: [0, LAST],
    pace: 0.7,
  },
];

export default function VecHnsw3D() {
  const p = usePalette();
  return (
    <AnimFrame title="HNSW as floors: walk, drop, walk again" steps={steps} interval={7000}>
      {(i, s) => <Scene index={i} step={s} p={p} />}
    </AnimFrame>
  );
}

function Scene({ index, step, p }: { index: number; step: Step; p: Palette }) {
  // The stop the ball has reached, stored with its step so a new step starts from its own first stop.
  const [reached, setReached] = useState({ index: -1, stop: 0 });
  const stop = step.walk ? (reached.index === index ? reached.stop : step.walk[0]) : -1;
  const here = stop >= 0 ? STOPS[stop] : null;
  const arrived = !!step.walk && stop === step.walk[1];
  const found = arrived && stop === LAST;
  const overview = step.floor === null;

  const visited = new Set(STOPS.slice(0, stop + 1).map((s) => `${s.node}@${s.layer}`));
  const compared = here && !found ? LAYERS[here.layer][here.node] : [];
  const probes = here ? compared.filter((n) => !visited.has(`${n}@${here.layer}`)).map((n): [Vec3, Vec3] => [point(here.node, here.layer), point(n, here.layer)]) : [];
  const kept = step.mark === 'kept' && !found ? KEPT : [];
  const missed = step.mark === 'missed';

  // A step away from the page color, so the floors stand out in dark mode too.
  const card = useMemo(() => `#${new THREE.Color(p.surface).lerp(new THREE.Color(p.fg), 0.04).getHexString()}`, [p]);

  const legend = [
    { label: 'Query', color: p.accent },
    ...(step.walk ? [{ label: 'Search route', color: p.warn }] : [{ label: 'Point', color: p.muted }]),
    ...(step.walk && !overview ? [{ label: 'Disc: closer than the best so far' }] : []),
    ...(found || missed ? [{ label: 'True nearest', color: p.ok }] : []),
  ];

  return (
    <Stage3D
      label="Three stacked floors, one per HNSW layer. A ball walks from point to point on the top floor, drops down a pillar, and walks the floors below toward the query. A disc around the query shrinks with each closer point."
      distance={step.distance}
      focus={step.focus}
      view={step.view}
      legend={legend}
      angle={OVERVIEW.view}
    >
      {here && (
        <>
          <Tag position={found ? below(TRUE_NN) : raise(point(here.node, here.layer), 0.36)} text={found ? `${here.node}: nearest` : kept.includes(here.node) ? `${here.node}: kept` : String(here.node)} color={found ? 'var(--ok)' : undefined} />
          {missed && <Tag position={below(TRUE_NN)} text={`${TRUE_NN}: closer, no link`} color="var(--ok)" />}
          {!overview && [...new Set([...kept, ...compared])].filter((n) => n !== here.node).map((n) => <Tag key={n} position={raise(point(n, here.layer), 0.32)} text={kept.includes(n) ? `${n}: kept` : String(n)} />)}
        </>
      )}
      <Tag position={point(TOY_ENTRY, 2, 0.5)} text="entry" show={!here} />
      <Tag position={at(TOY_Q, 2, 1.15)} text="query" show={overview} />

      {ALL.map((l) => {
        const active = step.floor === l;
        const above = !overview && l > step.floor!;
        const below = !overview && l < step.floor!;
        return (
          <group key={l}>
            <Cube
              pos={[0, FLOOR_Y[l] - 0.05, 0]}
              size={[SLAB[0], 0.1, SLAB[1]]}
              color={card}
              face={above ? 0 : 1}
              edge={above ? 0 : below ? 0.25 : 0.6}
              edgeColor={p.fg}
              solid
            />
            <Links segments={EDGES[l]} color={p.muted} opacity={above ? 0 : below ? 0.2 : active ? 0.55 : 0.5} width={1.3} />
            <Tag
              position={[-SLAB[0] / 2, FLOOR_Y[l], SLAB[1] / 2]}
              text={`layer ${l} · ${onLayer(l).length} points`}
              show={overview || active}
            />
            <Dot pos={at(TOY_Q, l)} color={p.accent} r={0.12} opacity={above ? 0 : 1} hint="The query. It is not a stored point." />
            {onLayer(l).map((i) => {
              const nearest = l === 0 && i === TRUE_NN && (found || missed);
              const looked = here?.layer === l && compared.includes(i);
              const onRoute = visited.has(`${i}@${l}`);
              return (
                <Dot
                  key={i}
                  pos={point(i, l)}
                  color={nearest ? p.ok : onRoute || (l === 0 && kept.includes(i)) ? p.warn : looked ? p.fg : p.muted}
                  r={nearest ? 0.16 : looked ? 0.12 : 0.09}
                  opacity={above ? (onRoute ? 0.5 : 0) : 1}
                  hint={`Point ${i}, distance ${toQuery(i).toFixed(1)} from the query.${TOY_LEVELS[i] > 0 ? ` It is on layers 0 to ${TOY_LEVELS[i]}.` : ''}`}
                />
              );
            })}
          </group>
        );
      })}

      <Links segments={PILLARS} color={p.muted} opacity={overview ? 0.55 : 0.15} width={1.2} />
      <Links segments={BEAM} color={p.accent} opacity={overview ? 0.6 : 0} width={1.6} />
      <Links segments={probes} color={p.fg} opacity={probes.length && !overview ? 0.9 : 0} width={2.2} />
      <Walker walk={step.walk} run={index} pace={step.pace} p={p} found={found} onStop={(s) => setReached({ index, stop: s })} />
    </Stage3D>
  );
}

const BALL = new THREE.SphereGeometry(0.17, 24, 16);
const PLATE = new THREE.PlaneGeometry(SLAB[0], SLAB[1]);
const QUERY_ON_PLATE = new THREE.Vector2(at(TOY_Q, 0)[0], -at(TOY_Q, 0)[2]);
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Share of each hop that the ball waits, so the reader can see the neighbors it compares. */
const WAIT = 0.45;

/** The moving parts: the ball, the trail behind it, and the disc. One clock drives all three, so they never disagree. */
function Walker({ walk, run, pace, p, found, onStop }: { walk: Step['walk']; run: number; pace: number; p: Palette; found: boolean; onStop: (stop: number) => void }) {
  const reduced = useReducedMotion();
  const wake = useWake();
  const ball = useRef<THREE.Group>(null);
  const plate = useRef<THREE.Mesh>(null);
  const clock = useRef({ run: -1, time: 0, stop: -1 }).current;

  const trail = useMemo(() => new LineSegmentsGeometry().setPositions(new Float32Array(LAST * 6)), []);
  useEffect(() => () => trail.dispose(), [trail]);
  const ink = useInk(trail, p.warn, 5, 1);
  const disc = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { center: { value: QUERY_ON_PLATE }, radius: { value: 0 }, tint: { value: new THREE.Color() } },
        vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform vec2 center; uniform float radius; uniform vec3 tint; varying vec2 at;
          void main() {
            float d = distance(at, center) - radius;
            float soft = fwidth(d);
            float inside = 1.0 - smoothstep(-soft, soft, d);
            float rim = 1.0 - smoothstep(0.018, 0.018 + soft, abs(d));
            gl_FragColor = vec4(tint, max(inside * 0.14, rim * 0.9));
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => disc.dispose(), [disc]);
  useEffect(() => {
    ink.material.color.set(p.warn);
    disc.uniforms.tint.value.set(p.accent);
    wake();
  }, [ink, disc, p, wake]);

  useFrame((_, dt) => {
    if (clock.run !== run) Object.assign(clock, { run, time: 0, stop: -1 });
    const on = walk !== null;
    ink.line.visible = on;
    if (ball.current) ball.current.visible = on;
    if (plate.current) plate.current.visible = on;
    if (!walk) return;

    const [from, to] = walk;
    clock.time = reduced ? Infinity : clock.time + Math.min(dt, MAX_DT);
    const legs = Math.min(to - from, clock.time / pace);
    const leg = Math.min(to, from + Math.floor(legs));
    const next = Math.min(to, leg + 1);
    const t = ease(Math.max(0, (legs % 1) - WAIT) / (1 - WAIT));
    if (legs < to - from) wake();
    if (clock.stop !== leg) {
      clock.stop = leg;
      onStop(leg);
    }

    const a = STOP_POS[leg];
    const b = STOP_POS[next];
    const hop = STOPS[leg].layer === STOPS[next].layer ? Math.sin(Math.PI * t) * 0.35 : 0;
    const x = mix(a[0], b[0], t);
    const y = mix(a[1], b[1], t);
    const z = mix(a[2], b[2], t);
    ball.current?.position.set(x, y + hop, z);
    plate.current?.position.setY(y - LIFT + 0.012);
    disc.uniforms.radius.value = mix(STOPS[leg].reach, STOPS[next].reach, t) * SCALE;

    const buffer = (trail.getAttribute('instanceStart') as THREE.InterleavedBufferAttribute).data;
    for (let i = 0; i < LAST; i++) {
      const start = i <= leg ? STOP_POS[i] : [x, y, z];
      const end = i < leg ? STOP_POS[i + 1] : [x, y, z];
      buffer.array.set([...start, ...end], i * 6);
    }
    buffer.needsUpdate = true;
  });

  return (
    <>
      <primitive object={ink.line} />
      <mesh ref={plate} geometry={PLATE} material={disc} rotation={[-Math.PI / 2, 0, 0]} visible={false} />
      <group ref={ball} visible={false}>
        <mesh geometry={BALL}>
          <meshToonMaterial color={found ? p.ok : p.warn} gradientMap={TOON_GRADIENT} />
        </mesh>
      </group>
    </>
  );
}
