import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowGroup, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

interface Step {
  caption: string;
  proxies: boolean;
  control: boolean;
  edgeLabel: string;
  edgeTone?: Tone;
  appSub: string;
  note?: string;
  noteTone?: Tone;
  packets: FlowPacket[];
  active: string[];
}

const steps: Step[] = [
  {
    caption:
      'Without a mesh, service A calls service B straight over the network. Every service must carry its own code for the hard parts: time limits, retries, encryption and metrics. With 50 services in 4 languages, that is 50 copies, written differently.',
    proxies: false,
    control: false,
    edgeLabel: 'plain call',
    appSub: 'retry + TLS + metrics code',
    packets: [{ from: 'appA', to: 'appB', label: 'call' }],
    active: ['appA'],
  },
  {
    caption:
      'Add a sidecar proxy next to each instance. The app now sends its call to the proxy beside it, on the same machine. The proxy forwards it to the proxy beside service B. The two proxies share a life: they start and stop with their app.',
    proxies: true,
    control: false,
    edgeLabel: 'proxy to proxy',
    appSub: 'business logic',
    packets: [
      { from: 'appA', to: 'proxyA', label: 'call' },
      { from: 'proxyA', to: 'proxyB', label: 'call', delay: 0.9 },
      { from: 'proxyB', to: 'appB', label: 'call', delay: 1.8 },
    ],
    active: ['proxyA'],
  },
  {
    caption:
      'The proxies encrypt the hop and each proves its identity to the other with a certificate. This is mutual TLS (mTLS): both sides show proof, not just the server. The apps still speak plain, simple calls to their own proxy.',
    proxies: true,
    control: false,
    edgeLabel: 'mTLS: both prove identity',
    edgeTone: 'ok',
    appSub: 'business logic',
    packets: [{ from: 'proxyA', to: 'proxyB', label: 'locked', tone: 'ok' }],
    active: ['proxyA', 'proxyB'],
  },
  {
    caption:
      'A control plane sits above them. It does not touch user traffic. It hands every proxy the same rules (timeouts, retries, which instances of B are healthy) and the certificates for identity. Change a rule once, and all proxies follow.',
    proxies: true,
    control: true,
    edgeLabel: 'mTLS: both prove identity',
    edgeTone: 'ok',
    appSub: 'business logic',
    note: 'rules + certificates',
    packets: [
      { from: 'control', to: 'proxyA', label: 'rules', tone: 'warn' },
      { from: 'control', to: 'proxyB', label: 'rules', tone: 'warn', delay: 0.3 },
    ],
    active: ['control'],
  },
  {
    caption:
      'Now the proxies also count every request, time every call and report it the same way for every service. The app code did not change. That is the gain, and the next sections show the price.',
    proxies: true,
    control: true,
    edgeLabel: 'mTLS + metrics',
    edgeTone: 'ok',
    appSub: 'business logic',
    note: 'same metrics from every service',
    noteTone: 'ok',
    packets: [{ from: 'appA', to: 'proxyA', label: 'call' }],
    active: ['proxyA', 'proxyB'],
  },
];

export default function SvcSidecarPath() {
  return (
    <AnimFrame title="A call with and without sidecar proxies" steps={steps} interval={4200}>
      {(i, step) => {
        const nodes: FlowNode[] = [
          { id: 'appA', x: 110, y: 205, w: 130, h: 56, label: 'Service A', sub: step.appSub },
          { id: 'appB', x: 610, y: 205, w: 130, h: 56, label: 'Service B', sub: step.appSub },
          ...(step.proxies
            ? [
                { id: 'proxyA', x: 262, y: 205, w: 96, h: 56, label: 'Proxy' } as FlowNode,
                { id: 'proxyB', x: 458, y: 205, w: 96, h: 56, label: 'Proxy' } as FlowNode,
              ]
            : []),
          ...(step.control ? [{ id: 'control', x: 360, y: 58, w: 200, h: 52, label: 'Control plane' } as FlowNode] : []),
        ];
        const edges: FlowEdge[] = step.proxies
          ? [
              { from: 'appA', to: 'proxyA', head: 'end', tone: 'muted' },
              { from: 'proxyA', to: 'proxyB', head: 'both', label: step.edgeLabel, tone: step.edgeTone ?? 'default', labelAt: [0, 70] },
              { from: 'proxyB', to: 'appB', head: 'end', tone: 'muted' },
              ...(step.control
                ? ([
                    { from: 'control', to: 'proxyA', head: 'end', dashed: true, tone: 'warn' },
                    { from: 'control', to: 'proxyB', head: 'end', dashed: true, tone: 'warn' },
                  ] as FlowEdge[])
                : []),
            ]
          : [{ from: 'appA', to: 'appB', head: 'both', label: step.edgeLabel, labelAt: [0, -22] }];
        const groups: FlowGroup[] = step.proxies
          ? [
              { x: 28, y: 150, w: 292, h: 110, label: 'one instance of A' },
              { x: 400, y: 150, w: 292, h: 110, label: 'one instance of B' },
            ]
          : [];
        const notes: FlowNote[] = step.note ? [{ x: 360, y: 14, text: step.note, anchor: 'middle', tone: step.noteTone }] : [];
        return (
          <FlowDiagram
            width={720}
            height={300}
            nodes={nodes}
            edges={edges}
            groups={groups}
            notes={notes}
            packets={step.packets}
            active={step.active}
            stepKey={i}
            label="Service A calls service B directly, then through a sidecar proxy beside each instance, then with a control plane that configures the proxies."
          />
        );
      }}
    </AnimFrame>
  );
}
