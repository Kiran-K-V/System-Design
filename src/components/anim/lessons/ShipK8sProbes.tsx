import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

type Mode = 'liveness' | 'readiness';

interface Step {
  caption: string;
  pod: { tone?: Tone; sub: string };
  inService: boolean;
  db: { tone?: Tone; sub: string };
  note?: string;
  noteTone?: Tone;
  packets?: FlowPacket[];
}

const liveness: Step[] = [
  {
    caption: 'Three pods serve users through a Service. Each pod has a health page. The liveness probe, the check that decides "restart this pod", calls that page. To be thorough, the page asks the database a question.',
    pod: { sub: 'liveness: ok' },
    inService: true,
    db: { sub: 'healthy' },
    packets: [{ from: 'users', to: 'svc', label: 'req' }],
  },
  {
    caption: 'The database gets slow. Maybe a heavy report is running. Users see slower pages, but the app code is fine.',
    pod: { sub: 'waiting on database' },
    inService: true,
    db: { tone: 'warn', sub: 'slow' },
  },
  {
    caption: 'The health page now waits for the database too, and the probe times out. Every pod fails its liveness probe at the same time. The probe says "this pod is stuck", but the pod is not stuck. Its helper is slow.',
    pod: { tone: 'warn', sub: 'liveness failing' },
    inService: true,
    db: { tone: 'warn', sub: 'slow' },
    note: 'the probe blames the pod for the database',
    noteTone: 'warn',
  },
  {
    caption: 'After a few failures in a row, the cluster restarts every pod. For a while no pod is up. Users get errors, which is worse than slow pages.',
    pod: { tone: 'bad', sub: 'restarting' },
    inService: false,
    db: { tone: 'warn', sub: 'slow' },
    note: 'restarts so far: 1 per pod',
    noteTone: 'bad',
  },
  {
    caption: 'The pods come back cold. Each opens fresh connections and refills its caches, which gives the slow database more work. The probe fails again, and the restarts repeat. The restarts did not fix the database. They only removed the servers.',
    pod: { tone: 'bad', sub: 'restart loop' },
    inService: false,
    db: { tone: 'bad', sub: 'still slow' },
    note: 'restarts so far: 4 per pod',
    noteTone: 'bad',
  },
];

const readiness: Step[] = [
  {
    caption: 'Same setup, split the right way. The liveness probe checks only the app itself: "am I stuck?". A separate readiness probe asks: "can I serve a request right now?". It may check the database.',
    pod: { sub: 'live: ok, ready: ok' },
    inService: true,
    db: { sub: 'healthy' },
    packets: [{ from: 'users', to: 'svc', label: 'req' }],
  },
  {
    caption: 'The database gets slow, as before. The app code is still fine.',
    pod: { sub: 'waiting on database' },
    inService: true,
    db: { tone: 'warn', sub: 'slow' },
  },
  {
    caption: 'Each pod fails its readiness probe. The cluster takes the pods out of the Service, so no new requests go to them. It does not restart them. Their liveness probe still passes, because the app itself is not stuck.',
    pod: { tone: 'warn', sub: 'not ready, running' },
    inService: false,
    db: { tone: 'warn', sub: 'slow' },
    note: 'restarts so far: 0',
    noteTone: 'ok',
  },
  {
    caption: 'The pods stay up and keep running their readiness probe on a timer. With no new user requests arriving, the database gets room to recover.',
    pod: { tone: 'warn', sub: 'not ready, running' },
    inService: false,
    db: { tone: 'ok', sub: 'recovering' },
    note: 'restarts so far: 0',
    noteTone: 'ok',
  },
  {
    caption: 'The probes pass again and the pods rejoin the Service. The outage was as long as the database problem and no longer. No restart storm made it worse.',
    pod: { tone: 'ok', sub: 'ready again' },
    inService: true,
    db: { tone: 'ok', sub: 'healthy' },
    packets: [{ from: 'users', to: 'svc', label: 'req', tone: 'ok' }],
  },
];

const ids = ['p1', 'p2', 'p3'];

export default function ShipK8sProbes({ mode }: { mode: Mode }) {
  const steps = mode === 'liveness' ? liveness : readiness;
  const title = mode === 'liveness' ? 'Liveness probe that checks the database' : 'Readiness checks the database, liveness does not';
  return (
    <AnimFrame title={title} steps={steps} interval={4000}>
      {(i, s) => {
        const nodes: FlowNode[] = [
          { id: 'users', x: 55, y: 150, w: 90, label: 'Users' },
          { id: 'svc', x: 205, y: 150, w: 120, label: 'Service' },
          ...ids.map((id, k) => ({ id, x: 440, y: 50 + k * 100, w: 170, h: 64, label: `Pod ${k + 1}`, sub: s.pod.sub, tone: s.pod.tone })),
          { id: 'db', x: 650, y: 150, w: 100, h: 90, label: 'Database', sub: s.db.sub, shape: 'db', tone: s.db.tone },
        ];
        const edges: FlowEdge[] = [
          { from: 'users', to: 'svc', head: 'both' },
          ...ids.map((id) => ({ from: 'svc', to: id, head: 'both' as const, dashed: !s.inService, tone: (s.inService ? 'default' : 'muted') as Tone })),
          ...ids.map((id) => ({ from: id, to: 'db', head: 'both' as const })),
        ];
        const notes: FlowNote[] = s.note ? [{ x: 360, y: 318, text: s.note, anchor: 'middle', tone: s.noteTone }] : [];
        return (
          <FlowDiagram
            width={720}
            height={330}
            nodes={nodes}
            edges={edges}
            notes={notes}
            packets={s.packets}
            stepKey={i}
            label="Three pods behind a Service, all calling one database. A slow database triggers health probes."
          />
        );
      }}
    </AnimFrame>
  );
}
