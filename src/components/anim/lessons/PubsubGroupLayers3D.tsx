import AnimFrame from '../AnimFrame';
import Stage3D from '../three/Stage3D';
import { Cube, type Vec3 } from '../three/blocks';
import { Links, Tag } from '../three/extras';
import { usePalette, type Palette } from '../three/theme';

/**
 * Four partitions as lanes of records. A consumer group is a layer of consumers above the lanes. Its committed offset
 * in a partition is a gate standing in that lane, and its lag is a strip from the gate to the newest record.
 * Offsets are examples.
 */

interface Step {
  caption: string;
  /** Groups shown, in the order of GROUPS. */
  groups: number;
  /** New records have arrived and the groups have moved on. */
  later: boolean;
  view: [number, number];
  distance: number;
  focusY: number;
}

const steps: Step[] = [
  {
    caption: 'A topic is split into partitions. Each partition is an ordered list of records, oldest on the left. Here are 4 partitions, P0 to P3.',
    groups: 0,
    later: false,
    view: [0.8, -0.3],
    distance: 10.5,
    focusY: 0,
  },
  {
    caption:
      'A consumer group reads the topic. Each partition goes to one consumer in the group: C1 reads P0 and P1, C2 reads P2 and P3. The gate in each lane is the bookmark of the group (its committed offset) in that partition.',
    groups: 1,
    later: false,
    view: [0.6, -0.35],
    distance: 11,
    focusY: 0.5,
  },
  {
    caption:
      'A second group, analytics, reads the same records with its own bookmarks. It has one consumer, so that consumer reads all four partitions. Reading does not remove records, so the two groups never get in the way of each other.',
    groups: 2,
    later: false,
    view: [0.5, -0.35],
    distance: 12.5,
    focusY: 1,
  },
  {
    caption:
      'New records arrive at the right end. Each group moves at its own speed. The gap between the newest record and a bookmark is the lag of that group, drawn as a strip on the lane. Billing is almost up to date. Analytics is far behind.',
    groups: 2,
    later: true,
    view: [0.65, -0.3],
    distance: 12,
    focusY: 0.9,
  },
];

const LANE_Z = [1.8, 0.6, -0.6, -1.8];
const RECORDS = 11;
const EARLY = 8;
const x = (offset: number) => (offset - (RECORDS - 1) / 2) * 0.62;

interface Group {
  name: string;
  tone: 'accent' | 'ok';
  /** Height of the layer the consumers stand on. */
  y: number;
  consumers: { name: string; lanes: number[] }[];
  early: number[];
  late: number[];
  /** Where the lag strip lies across the lane. */
  stripZ: number;
}
const GROUPS: Group[] = [
  { name: 'billing', tone: 'accent', y: 1.5, consumers: [{ name: 'C1', lanes: [0, 1] }, { name: 'C2', lanes: [2, 3] }], early: [6, 5, 7, 4], late: [9, 10, 9, 8], stripZ: 0.2 },
  { name: 'analytics', tone: 'ok', y: 2.7, consumers: [{ name: 'A1', lanes: [0, 1, 2, 3] }], early: [2, 3, 1, 2], late: [3, 4, 2, 3], stripZ: -0.2 },
];
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

export default function PubsubGroupLayers3D() {
  const p = usePalette();
  return (
    <AnimFrame title="Consumer groups as layers over the same partitions" steps={steps} interval={6000}>
      {(_, s) => <Scene step={s} p={p} />}
    </AnimFrame>
  );
}

function Scene({ step, p }: { step: Step; p: Palette }) {
  const newest = step.later ? RECORDS - 1 : EARLY - 1;
  const legend = [
    { label: 'Record', color: p.muted },
    ...(step.later ? [{ label: 'New record', color: p.warn }] : []),
    ...GROUPS.slice(0, step.groups).map((g) => ({ label: `${g.name === 'billing' ? 'Billing' : 'Analytics'} group and its bookmarks`, color: p[g.tone] })),
  ];

  return (
    <Stage3D
      label="Four partitions drawn as lanes of records. Consumers of two groups stand in layers above and are linked to a bookmark gate in each lane they read."
      distance={step.distance}
      legend={legend}
      angle={steps[0].view}
      view={step.view}
      focus={[0, step.focusY, 0]}
      ground={-0.35}
      groundSize={14}
    >
      {LANE_Z.map((z, lane) => (
        <group key={lane}>
          {Array.from({ length: RECORDS }, (_, i) => {
            const here = i <= newest;
            return (
              <Cube
                key={i}
                pos={[x(i) + (here ? 0 : 1.6), 0, z]}
                size={[0.5, 0.26, 0.8]}
                color={i >= EARLY ? p.warn : p.muted}
                face={here ? 0.6 : 0}
                edge={here ? 0.45 : 0}
                edgeColor={p.fg}
                hint={`P${lane}, offset ${i}. Records are never edited. New ones are added on the right.`}
              />
            );
          })}
          <Tag position={[x(0) - 0.75, 0, z]} text={`P${lane}`} />
        </group>
      ))}

      {GROUPS.map((g, gi) => {
        const on = gi < step.groups;
        const color = p[g.tone];
        const at = step.later ? g.late : g.early;
        return (
          <group key={g.name}>
            {g.consumers.map((c) => {
              const pos: Vec3 = [x(mean(c.lanes.map((l) => at[l]))), g.y, mean(c.lanes.map((l) => LANE_Z[l]))];
              const links = c.lanes.map((l): [Vec3, Vec3] => [pos, [x(at[l]) + 0.31, 0.75, LANE_Z[l]]]);
              return (
                <group key={c.name}>
                  <Cube pos={pos} size={[0.7, 0.4, 0.7]} color={color} face={on ? 0.8 : 0} edge={on ? 0.8 : 0} edgeColor={p.fg} hint={`Consumer ${c.name} of the ${g.name} group. Reads ${c.lanes.map((l) => `P${l}`).join(', ')}.`} />
                  <Links segments={links} color={color} opacity={on ? 0.8 : 0} width={1.8} />
                  <Tag position={[pos[0], pos[1] + 0.6, pos[2]]} text={`${g.name} · ${c.name}`} color={`var(--${g.tone})`} show={on} />
                </group>
              );
            })}
            {LANE_Z.map((z, lane) => {
              const gate = x(at[lane]) + 0.31;
              const end = x(newest) + 0.31;
              const lag = newest - at[lane];
              const strip = on && step.later && lag > 0;
              return (
                <group key={lane}>
                  <Cube pos={[gate, 0.3, z]} size={[0.08, 0.9, 0.92]} color={color} face={on ? 0.9 : 0} edge={on ? 0.8 : 0} edgeColor={color} hint={`Bookmark of the ${g.name} group in P${lane}: it has read up to offset ${at[lane]}.`} />
                  <Cube
                    pos={[(gate + end) / 2, 0.2, z + g.stripZ]}
                    size={[Math.max(end - gate, 0.01), 0.1, 0.22]}
                    color={color}
                    face={strip ? 0.9 : 0}
                    edge={strip ? 0.6 : 0}
                    edgeColor={p.fg}
                    hint={`Lag of the ${g.name} group in P${lane}: ${lag} record${lag === 1 ? '' : 's'}.`}
                  />
                </group>
              );
            })}
          </group>
        );
      })}
      <Tag position={[x(7), 0.5, 2.4]} text="analytics lag" color="var(--ok)" show={step.later} />
    </Stage3D>
  );
}
