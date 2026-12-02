import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowGroup, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

interface Step {
  caption: string;
  note: string;
  noteTone?: Tone;
  packets: FlowPacket[];
  active: string[];
  metaTone?: Tone;
  metaSub: string;
  fetchEdge: 'ok' | 'bad' | 'blocked' | 'idle';
  guard?: boolean;
}

const steps: Step[] = [
  {
    caption: 'A profile page has an "import my photo from a link" feature. A user pastes a link. The import service, running on one of your cloud machines, downloads the picture. The user chose the address, but your server makes the request.',
    note: 'normal use',
    packets: [
      { from: 'user', to: 'svc', label: 'photos.in/me.jpg' },
      { from: 'svc', to: 'web', label: 'fetch', delay: 1.2 },
    ],
    active: ['svc'],
    metaSub: '169.254.169.254',
    fetchEdge: 'ok',
  },
  {
    caption: 'An attacker pastes a different "link": the address of the metadata service. A cloud machine has a private address that hands out facts about itself, including short-lived credentials for the machine. Only code on the machine can reach it. The import service is code on the machine.',
    note: 'the attacker picks the address',
    noteTone: 'warn',
    packets: [{ from: 'user', to: 'svc', label: '169.254.169.254', tone: 'warn' }],
    active: ['svc'],
    metaSub: '169.254.169.254',
    fetchEdge: 'idle',
  },
  {
    caption: 'With no defence, the service fetches it like any other link. The metadata service answers with credentials. The service passes the reply back to the attacker. The attacker never touched the private network. They made your server do it. That is server-side request forgery (SSRF).',
    note: 'credentials leak',
    noteTone: 'bad',
    packets: [
      { from: 'svc', to: 'meta', label: 'GET', tone: 'bad' },
      { from: 'meta', to: 'svc', label: 'credentials', tone: 'bad', delay: 1.2 },
    ],
    active: ['meta'],
    metaTone: 'bad',
    metaSub: 'gives credentials away',
    fetchEdge: 'bad',
  },
  {
    caption: 'Defence one: before fetching, the service resolves the name to its real numeric address and checks it against rules. Internal and private ranges are refused. Only allowed schemes and ports pass. Redirects are off, so a public page cannot bounce the fetch inward.',
    note: 'refused before any request',
    noteTone: 'ok',
    packets: [],
    active: ['svc'],
    metaTone: 'ok',
    metaSub: 'never contacted',
    fetchEdge: 'blocked',
    guard: true,
  },
  {
    caption: 'Defence two, in case a check is missed: the machine is set to require a session token for metadata. A token needs a separate PUT request first. A plain GET from a bug in the fetcher gets 401, not credentials.',
    note: 'second layer: IMDSv2 token',
    noteTone: 'ok',
    packets: [
      { from: 'svc', to: 'meta', label: 'GET', tone: 'warn' },
      { from: 'meta', to: 'svc', label: '401', tone: 'ok', delay: 1.2 },
    ],
    active: ['meta'],
    metaTone: 'ok',
    metaSub: 'needs a token',
    fetchEdge: 'bad',
  },
];

export default function SecApiSsrf() {
  return (
    <AnimFrame title="A photo import that fetches the wrong address" steps={steps} interval={4200}>
      {(i, s) => {
        const nodes: FlowNode[] = [
          { id: 'user', x: 75, y: 140, w: 110, h: 60, label: 'User' },
          { id: 'svc', x: 262, y: 140, w: 170, h: 70, label: 'Import service', sub: s.guard ? 'checks the address' : 'fetches any link', tone: s.guard ? 'ok' : undefined },
          { id: 'meta', x: 468, y: 242, w: 190, h: 64, label: 'Metadata service', sub: s.metaSub, tone: s.metaTone },
          { id: 'web', x: 650, y: 140, w: 120, h: 60, label: 'Public site' },
        ];
        const edges: FlowEdge[] = [
          { from: 'user', to: 'svc', head: 'both' },
          { from: 'svc', to: 'web', head: 'both' },
          {
            from: 'svc',
            to: 'meta',
            head: 'both',
            dashed: s.fetchEdge !== 'bad' && s.fetchEdge !== 'ok',
            tone: s.fetchEdge === 'bad' ? 'bad' : s.fetchEdge === 'blocked' ? 'muted' : 'muted',
          },
        ];
        const groups: FlowGroup[] = [{ x: 170, y: 68, w: 400, h: 218, label: 'Your cloud machine' }];
        const notes: FlowNote[] = [{ x: 20, y: 22, text: s.note, size: 14, tone: s.noteTone }];
        return (
          <FlowDiagram
            width={720}
            height={310}
            nodes={nodes}
            edges={edges}
            groups={groups}
            notes={notes}
            active={s.active}
            packets={s.packets}
            stepKey={i}
            label="A photo import service on a cloud machine. An attacker supplies the address of the metadata service. Address checks and a session token stop the leak."
          />
        );
      }}
    </AnimFrame>
  );
}
