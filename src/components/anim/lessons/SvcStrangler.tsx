import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

interface Step {
  caption: string;
  showRouter: boolean;
  showNew: boolean;
  legacyRoutes: string;
  newRoutes: string;
  legacyTone?: Tone;
  newTone?: Tone;
  note?: string;
  noteTone?: Tone;
  packets: FlowPacket[];
  active: string[];
}

const steps: Step[] = [
  {
    caption: 'The old system (the legacy monolith) serves every route: /checkout, /reports and /catalog. Users talk to it directly.',
    showRouter: false,
    showNew: false,
    legacyRoutes: '/checkout  /reports  /catalog',
    newRoutes: '',
    packets: [{ from: 'client', to: 'legacy', label: '/reports' }],
    active: ['legacy'],
  },
  {
    caption:
      'Step one changes nothing for users. Put a routing layer in front, such as a reverse proxy or an API gateway. For now it sends every route to the old system. You gain one place where you can steer traffic.',
    showRouter: true,
    showNew: false,
    legacyRoutes: '/checkout  /reports  /catalog',
    newRoutes: '',
    packets: [
      { from: 'client', to: 'router', label: '/reports' },
      { from: 'router', to: 'legacy', label: '/reports', delay: 0.9 },
    ],
    active: ['router'],
  },
  {
    caption: 'The team builds Reports as a new service. Then it flips one rule in the routing layer: /reports goes to the new service. Checkout and Catalog still go to the old system.',
    showRouter: true,
    showNew: true,
    legacyRoutes: '/checkout  /catalog',
    newRoutes: '/reports',
    newTone: 'ok',
    packets: [
      { from: 'client', to: 'router', label: '/reports' },
      { from: 'router', to: 'new', label: '/reports', delay: 0.9 },
    ],
    active: ['new'],
  },
  {
    caption: 'The new service misbehaves under real traffic. Rollback is one rule: send /reports back to the old system, which still has the code. This is why you move one route at a time.',
    showRouter: true,
    showNew: true,
    legacyRoutes: '/checkout  /reports  /catalog',
    newRoutes: 'no routes',
    newTone: 'bad',
    note: 'rule flipped back',
    noteTone: 'warn',
    packets: [
      { from: 'client', to: 'router', label: '/reports' },
      { from: 'router', to: 'legacy', label: '/reports', delay: 0.9, tone: 'warn' },
    ],
    active: ['router'],
  },
  {
    caption: 'After the fix, Reports moves again, and then Catalog follows. Each move is small and can be undone. The old system now serves only Checkout.',
    showRouter: true,
    showNew: true,
    legacyRoutes: '/checkout',
    newRoutes: '/reports  /catalog',
    newTone: 'ok',
    packets: [
      { from: 'client', to: 'router', label: '/catalog' },
      { from: 'router', to: 'new', label: '/catalog', delay: 0.9 },
    ],
    active: ['new'],
  },
  {
    caption: 'The last route moves. The old system gets no traffic, so you switch it off. Like the strangler fig vine that slowly grows around a tree, the new system has replaced the old one while it was running.',
    showRouter: true,
    showNew: true,
    legacyRoutes: 'retired',
    newRoutes: '/checkout  /reports  /catalog',
    legacyTone: 'muted',
    newTone: 'ok',
    packets: [
      { from: 'client', to: 'router', label: '/checkout' },
      { from: 'router', to: 'new', label: '/checkout', delay: 0.9 },
    ],
    active: ['new'],
  },
];

export default function SvcStrangler() {
  return (
    <AnimFrame title="Replacing a system one route at a time" steps={steps} interval={4200}>
      {(i, step) => {
        const nodes: FlowNode[] = [
          { id: 'client', x: 60, y: 160, w: 96, h: 52, label: 'Users' },
          ...(step.showRouter ? [{ id: 'router', x: 270, y: 160, w: 140, h: 60, label: 'Router', sub: 'proxy or gateway' } as FlowNode] : []),
          { id: 'legacy', x: 580, y: 70, w: 230, h: 64, label: 'Old system', sub: step.legacyRoutes, tone: step.legacyTone },
          ...(step.showNew ? [{ id: 'new', x: 580, y: 250, w: 230, h: 64, label: 'New services', sub: step.newRoutes, tone: step.newTone } as FlowNode] : []),
        ];
        const from = step.showRouter ? 'router' : 'client';
        const edges: FlowEdge[] = [
          ...(step.showRouter ? [{ from: 'client', to: 'router', head: 'end' } as FlowEdge] : []),
          { from, to: 'legacy', head: 'end', tone: step.legacyTone === 'muted' ? 'muted' : 'default', dashed: step.legacyTone === 'muted' },
          ...(step.showNew ? [{ from, to: 'new', head: 'end', tone: step.newRoutes === 'no routes' ? 'muted' : 'default', dashed: step.newRoutes === 'no routes' } as FlowEdge] : []),
        ];
        const notes: FlowNote[] = step.note ? [{ x: 270, y: 225, text: step.note, anchor: 'middle', tone: step.noteTone }] : [];
        return (
          <FlowDiagram
            width={720}
            height={320}
            nodes={nodes}
            edges={edges}
            notes={notes}
            packets={step.packets}
            active={step.active}
            stepKey={i}
            label="A router in front of an old system and a new system. Routes move from the old system to the new one, one at a time."
          />
        );
      }}
    </AnimFrame>
  );
}
