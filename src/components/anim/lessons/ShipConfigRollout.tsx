import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

type Mode = 'all' | 'staged';
type R = { tone?: Tone; sub: string };

interface Step {
  caption: string;
  store: string;
  gate?: R;
  regions: [R, R, R, R];
  packets: FlowPacket[];
  note?: string;
  noteTone?: Tone;
  active: string[];
}

const ok = (v: string): R => ({ sub: v });
const v8: [R, R, R, R] = [ok('config v8'), ok('config v8'), ok('config v8'), ok('config v8')];
const ids = ['r1', 'r2', 'r3', 'r4'];

const allAtOnce: Step[] = [
  {
    caption: 'One config file feeds four regions. Version 8 runs everywhere and all is well. A region is a group of data centers in one part of the world.',
    store: 'v8',
    regions: v8,
    packets: [],
    active: ['store'],
  },
  {
    caption: 'Someone saves version 9. One value in it is wrong. The system pushes the new file to every region at the same moment, with no checks and no pause.',
    store: 'v9 pushed',
    regions: v8,
    packets: ids.map((id, i) => ({ from: 'store', to: id, label: 'v9', tone: 'warn' as Tone, delay: i * 0.1 })),
    note: 'push to all regions',
    noteTone: 'warn',
    active: ['store'],
  },
  {
    caption: 'All four regions load v9 and start to fail. No region is left on v8 to carry users. A user in any city sees errors.',
    store: 'v9',
    regions: [0, 1, 2, 3].map(() => ({ tone: 'bad' as Tone, sub: 'v9: failing' })) as [R, R, R, R],
    packets: [],
    note: 'blast radius: 4 of 4 regions',
    noteTone: 'bad',
    active: [],
  },
  {
    caption: 'The fix is to push v8 again. But the fix must reach every region too, while the whole system is down. The blast radius is how much one change can break. Here it was everything.',
    store: 'v8 again',
    regions: [0, 1, 2, 3].map(() => ({ tone: 'bad' as Tone, sub: 'still failing' })) as [R, R, R, R],
    packets: ids.map((id, i) => ({ from: 'store', to: id, label: 'v8', tone: 'ok' as Tone, delay: i * 0.1 })),
    note: 'rollback also goes everywhere',
    noteTone: 'warn',
    active: ['store'],
  },
];

const staged: Step[] = [
  {
    caption: 'The same four regions. This time a check step and a staged rollout sit between the file and the regions. Version 8 runs everywhere.',
    store: 'v8',
    gate: ok('schema + load test'),
    regions: v8,
    packets: [],
    active: ['store'],
  },
  {
    caption: 'Someone saves version 9 with the same wrong value. The check runs first. The value is a valid number in the allowed range, so the check passes. A check can catch a typo. It cannot know that a legal value is a bad idea.',
    store: 'v9 saved',
    gate: { tone: 'ok', sub: 'v9 passes' },
    regions: v8,
    packets: [{ from: 'store', to: 'gate', label: 'v9', tone: 'warn' }],
    note: 'validation passed',
    noteTone: 'ok',
    active: ['gate'],
  },
  {
    caption: 'The rollout starts with Region 1 only. This is the canary: the small first group that tries the change. The other three regions stay on v8.',
    store: 'v9',
    gate: { tone: 'ok', sub: 'stage 1 of 2' },
    regions: [{ sub: 'v9 (canary)' }, ok('config v8'), ok('config v8'), ok('config v8')],
    packets: [{ from: 'gate', to: 'r1', label: 'v9', tone: 'accent' }],
    active: ['r1'],
  },
  {
    caption: 'Bake time: the rollout waits and watches. It compares Region 1 with the regions still on v8. The watched signals are the error rate and the slowness of answers.',
    store: 'v9',
    gate: { tone: 'warn', sub: 'baking' },
    regions: [{ tone: 'warn', sub: 'errors rising' }, ok('config v8'), ok('config v8'), ok('config v8')],
    packets: [],
    note: 'bake: watching errors and latency',
    noteTone: 'warn',
    active: ['gate'],
  },
  {
    caption: 'Region 1 crosses the error limit. The rollout halts by itself. Regions 2, 3 and 4 never receive v9, so their users notice nothing.',
    store: 'v9 halted',
    gate: { tone: 'bad', sub: 'halted' },
    regions: [{ tone: 'bad', sub: 'v9: failing' }, ok('config v8'), ok('config v8'), ok('config v8')],
    packets: [],
    note: 'blast radius: 1 of 4 regions',
    noteTone: 'bad',
    active: [],
  },
  {
    caption: 'Automatic rollback: Region 1 returns to v8, the last version that was known to work. A person fixes v9 later, with no outage clock running.',
    store: 'v8 restored',
    gate: { tone: 'ok', sub: 'rolled back' },
    regions: v8,
    packets: [{ from: 'gate', to: 'r1', label: 'v8', tone: 'ok' }],
    note: 'short damage, one region',
    noteTone: 'ok',
    active: ['r1'],
  },
];

export default function ShipConfigRollout({ mode }: { mode: Mode }) {
  const steps = mode === 'all' ? allAtOnce : staged;
  const title = mode === 'all' ? 'A config change pushed to every region at once' : 'The same change, rolled out in stages';
  return (
    <AnimFrame title={title} steps={steps} interval={3600}>
      {(i, s) => {
        const nodes: FlowNode[] = [
          { id: 'store', x: 85, y: 165, w: 130, h: 70, label: 'Config', sub: s.store },
          ...(s.gate ? [{ id: 'gate', x: 300, y: 165, w: 130, h: 70, label: 'Check', sub: s.gate.sub, tone: s.gate.tone } as FlowNode] : []),
          ...ids.map((id, k) => ({
            id,
            x: 600,
            y: 50 + k * 72,
            w: 170,
            h: 56,
            label: `Region ${k + 1}`,
            sub: s.regions[k].sub,
            tone: s.regions[k].tone,
          })),
        ];
        const from = s.gate ? 'gate' : 'store';
        const edges: FlowEdge[] = [
          ...(s.gate ? [{ from: 'store', to: 'gate' } as FlowEdge] : []),
          ...ids.map((id) => ({ from, to: id, dashed: !!s.gate && i >= 2 && i <= 4 && id !== 'r1' })),
        ];
        const notes: FlowNote[] = s.note ? [{ x: 300, y: 300, text: s.note, anchor: 'middle', tone: s.noteTone }] : [];
        return (
          <FlowDiagram
            width={720}
            height={320}
            nodes={nodes}
            edges={edges}
            notes={notes}
            packets={s.packets}
            active={s.active}
            stepKey={i}
            label="A config file is sent to four regions, either all at once or in stages."
          />
        );
      }}
    </AnimFrame>
  );
}
