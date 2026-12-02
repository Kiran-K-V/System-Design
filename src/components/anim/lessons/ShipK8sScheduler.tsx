import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type Tone = 'ok' | 'warn' | 'bad' | 'accent' | 'muted';
type Where = 'pending' | 0 | 1 | 2;

interface Pod {
  id: number;
  at: Where;
  slot?: number;
  tone: Tone;
  text?: string;
}

interface Step {
  caption: string;
  down: boolean;
  pods: Pod[];
  status: string;
  statusTone: Tone;
}

const steps: Step[] = [
  {
    caption: 'A cluster is a group of servers run as one. Each server is a node. You tell the Deployment: keep 3 copies of this app running. So far nothing runs.',
    down: false,
    pods: [],
    status: 'running 0 of 3',
    statusTone: 'warn',
  },
  {
    caption: 'The Deployment notices that 0 copies run and 3 are wanted. It creates 3 pods. A pod is one running copy of the app. A new pod is not on any node yet, so it waits.',
    down: false,
    pods: [
      { id: 1, at: 'pending', tone: 'warn', text: 'pod 1 waiting' },
      { id: 2, at: 'pending', tone: 'warn', text: 'pod 2 waiting' },
      { id: 3, at: 'pending', tone: 'warn', text: 'pod 3 waiting' },
    ],
    status: 'running 0 of 3',
    statusTone: 'warn',
  },
  {
    caption: 'The scheduler picks a node with free room for each waiting pod and puts the pod there. Now 3 copies run, one on each node.',
    down: false,
    pods: [
      { id: 1, at: 0, slot: 0, tone: 'ok' },
      { id: 2, at: 1, slot: 0, tone: 'ok' },
      { id: 3, at: 2, slot: 0, tone: 'ok' },
    ],
    status: 'running 3 of 3',
    statusTone: 'ok',
  },
  {
    caption: 'Node 2 fails: a power fault, or a crashed machine. Its pod is gone with it. No person has been paged yet. The cluster now runs 2 copies and wants 3.',
    down: true,
    pods: [
      { id: 1, at: 0, slot: 0, tone: 'ok' },
      { id: 2, at: 1, slot: 0, tone: 'bad', text: 'pod 2 lost' },
      { id: 3, at: 2, slot: 0, tone: 'ok' },
    ],
    status: 'running 2 of 3',
    statusTone: 'bad',
  },
  {
    caption: 'The Deployment keeps comparing "wanted" with "running". It sees a gap of one and creates a replacement, pod 4. The replacement is a brand-new pod. It does not carry over anything from pod 2.',
    down: true,
    pods: [
      { id: 1, at: 0, slot: 0, tone: 'ok' },
      { id: 3, at: 2, slot: 0, tone: 'ok' },
      { id: 4, at: 'pending', tone: 'warn', text: 'pod 4 waiting' },
    ],
    status: 'running 2 of 3',
    statusTone: 'warn',
  },
  {
    caption: 'The scheduler skips the dead node and puts pod 4 on a healthy one. The cluster is back to 3 copies. Nobody had to wake up at 3 a.m. Anything that pod 2 saved on its own disk is gone, so keep important data in a database.',
    down: true,
    pods: [
      { id: 1, at: 0, slot: 0, tone: 'ok' },
      { id: 3, at: 2, slot: 0, tone: 'ok' },
      { id: 4, at: 0, slot: 1, tone: 'accent' },
    ],
    status: 'running 3 of 3',
    statusTone: 'ok',
  },
];

const NODE_X = [130, 360, 590];
const NODE_Y = 225;
const SLOT_Y = [200, 262];
const PENDING_X: Record<number, number> = { 1: 130, 2: 360, 3: 590, 4: 360 };

const COLOR: Record<Tone, string> = {
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  bad: 'var(--bad)',
  accent: 'var(--accent)',
  muted: 'var(--muted)',
};

export default function ShipK8sScheduler() {
  return (
    <AnimFrame title="A node fails and the cluster heals itself" steps={steps} interval={3800}>
      {(_i, s) => (
        <SketchSvg width={720} height={330} label="Three nodes run pods. Node 2 fails and a replacement pod starts on a healthy node.">
          <HandText x={24} y={26} size={TEXT_SIZES.heading} anchor="start" color="var(--muted)">
            Deployment: keep 3 pods running
          </HandText>
          <HandText x={696} y={26} size={TEXT_SIZES.heading} anchor="end" color={COLOR[s.statusTone]}>
            {s.status}
          </HandText>
          {NODE_X.map((x, n) => {
            const dead = s.down && n === 1;
            return (
              <g key={n}>
                <SketchBox
                  cx={x}
                  cy={NODE_Y}
                  w={200}
                  h={190}
                  r={16}
                  seed={seedOf(`node${n}${dead ? 'x' : ''}`)}
                  stroke={dead ? COLOR.bad : 'var(--muted)'}
                  fill={dead ? COLOR.bad : undefined}
                  dashed={!dead}
                />
                <HandText x={x} y={NODE_Y - 75} size={TEXT_SIZES.heading} color={dead ? COLOR.bad : 'var(--fg)'}>
                  {dead ? `Node ${n + 1}: down` : `Node ${n + 1}`}
                </HandText>
              </g>
            );
          })}
          {s.pods.map((p) => {
            const pending = p.at === 'pending';
            const cx = pending ? PENDING_X[p.id] : NODE_X[p.at as number];
            const cy = pending ? 90 : SLOT_Y[p.slot ?? 0];
            return (
              <g key={`${p.id}-${String(p.at)}-${p.slot ?? 0}-${p.tone}`}>
                <SketchBox
                  cx={cx}
                  cy={cy}
                  w={pending ? 160 : 140}
                  h={44}
                  r={8}
                  seed={seedOf(`pod${p.id}`)}
                  stroke={COLOR[p.tone]}
                  strokeWidth={p.tone === 'accent' ? 2.2 : 1.4}
                  fill={p.tone === 'accent' || p.tone === 'bad' ? COLOR[p.tone] : undefined}
                  dashed={pending || p.tone === 'bad'}
                />
                <HandText x={cx} y={cy} size={TEXT_SIZES.label} color={p.tone === 'bad' ? COLOR.bad : 'var(--fg)'}>
                  {p.text ?? `pod ${p.id}`}
                </HandText>
              </g>
            );
          })}
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
