import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

interface Step {
  caption: string;
  layout: 'shared' | 'owned';
  /** Tone of a service by id. */
  tones?: Record<string, Tone>;
  subs?: Record<string, string>;
  /** Which links to draw in the owned layout. */
  links: 'none' | 'api' | 'events';
  note?: string;
  noteTone?: Tone;
  packets?: FlowPacket[];
  active?: string[];
  dbTone?: Tone;
  ordersTone?: Tone;
}

const steps: Step[] = [
  {
    caption:
      'Six services all read and write one orders table in one database. Each arrow is a team that depends on the exact shape of that table: its column names, types and meaning.',
    layout: 'shared',
    links: 'none',
    note: 'shared orders table',
  },
  {
    caption:
      'The Checkout team renames a column. Four of the other teams had code that used it. Their queries break at once. Nobody could change the table safely without asking every team first.',
    layout: 'shared',
    tones: { checkout: 'accent', billing: 'bad', shipping: 'bad', support: 'bad', reports: 'bad' },
    links: 'none',
    note: 'rename column: breaks 4 teams',
    noteTone: 'bad',
    active: ['checkout'],
  },
  {
    caption:
      'Fix one: one service owns the data. Only the Orders service touches its database. Everyone else must ask Orders through its public API. Orders can now change its tables freely, as long as the API keeps working.',
    layout: 'owned',
    links: 'api',
    note: 'ask the owner, every time',
    active: ['orders'],
  },
  {
    caption:
      'The price of asking: the answer is always fresh, but every caller now depends on Orders being up and fast. When Orders is down, all five callers are down for these reads too. This coupling happens while the system runs.',
    layout: 'owned',
    links: 'api',
    ordersTone: 'bad',
    tones: { billing: 'warn', shipping: 'warn', support: 'warn', reports: 'warn', search: 'warn' },
    note: 'Orders is down: everyone waits',
    noteTone: 'bad',
  },
  {
    caption:
      'Fix two: Orders announces each change as an event (a small message, such as "order 42 now ships to this address"). Each service keeps its own copy of just the fields it needs. Reads are local and fast, and Orders can be down without stopping them.',
    layout: 'owned',
    links: 'events',
    note: 'owner writes, others keep copies',
    noteTone: 'ok',
    packets: [
      { from: 'orders', to: 'events', label: 'changed' },
      { from: 'events', to: 'billing', label: 'changed', delay: 0.9 },
      { from: 'events', to: 'shipping', label: 'changed', delay: 1.0 },
    ],
    active: ['events'],
  },
  {
    caption:
      'The price of copies: a copy can be behind. Here the Shipping copy has not yet seen the latest change, so it shows an old value for a while. You accept that delay in return for speed and independence.',
    layout: 'owned',
    links: 'events',
    tones: { shipping: 'warn' },
    subs: { shipping: 'copy is behind' },
    note: 'copies lag, the owner writes',
    noteTone: 'warn',
    active: ['shipping'],
  },
];

const OWNERS = ['billing', 'shipping', 'support', 'reports', 'search'] as const;
const NAMES: Record<string, string> = { billing: 'Billing', shipping: 'Shipping', support: 'Support', reports: 'Reports', search: 'Search' };

export default function SvcOwnership() {
  return (
    <AnimFrame title="From one shared table to owned data" steps={steps} interval={4200}>
      {(i, step) => {
        const t = step.tones ?? {};
        const subs = step.subs ?? {};
        let nodes: FlowNode[];
        let edges: FlowEdge[];
        if (step.layout === 'shared') {
          const left = ['checkout', 'billing', 'shipping'];
          const right = ['support', 'reports', 'search'];
          const label: Record<string, string> = { checkout: 'Checkout', ...NAMES };
          nodes = [
            { id: 'db', x: 360, y: 165, w: 150, h: 84, shape: 'db', label: 'orders', sub: 'one table' },
            ...left.map((id, k) => ({ id, x: 100, y: 55 + k * 100, w: 130, h: 48, label: label[id], tone: t[id] ?? ('default' as Tone) })),
            ...right.map((id, k) => ({ id, x: 620, y: 55 + k * 100, w: 130, h: 48, label: label[id], tone: t[id] ?? ('default' as Tone) })),
          ];
          edges = [...left, ...right].map((id) => ({ from: id, to: 'db', head: 'both' as const, tone: t[id] === 'bad' ? ('bad' as Tone) : t[id] === 'accent' ? ('accent' as Tone) : ('muted' as Tone) }));
        } else {
          nodes = [
            { id: 'orders', x: 90, y: 150, w: 130, h: 56, label: 'Orders', sub: 'the owner', tone: step.ordersTone },
            { id: 'ordersdb', x: 90, y: 270, w: 130, h: 70, shape: 'db', label: 'orders', sub: 'private' },
            ...(step.links === 'events' ? [{ id: 'events', x: 330, y: 150, w: 120, h: 56, label: 'Events', sub: 'from outbox' } as FlowNode] : []),
            ...OWNERS.map((id, k) => ({
              id,
              x: 610,
              y: 36 + k * 62,
              w: 150,
              h: 50,
              label: NAMES[id],
              sub: step.links === 'events' ? (subs[id] ?? 'own copy') : subs[id],
              tone: t[id] ?? ('default' as Tone),
            })),
          ];
          edges = [{ from: 'orders', to: 'ordersdb', head: 'both' }];
          if (step.links === 'api') {
            OWNERS.forEach((id) => edges.push({ from: id, to: 'orders', head: 'end', tone: step.ordersTone === 'bad' ? 'bad' : 'muted' }));
          } else if (step.links === 'events') {
            edges.push({ from: 'orders', to: 'events', head: 'end' });
            OWNERS.forEach((id) => edges.push({ from: 'events', to: id, head: 'end', dashed: true, tone: 'muted' }));
          }
        }
        const notes: FlowNote[] = step.note ? [{ x: step.layout === 'shared' ? 360 : 340, y: step.layout === 'shared' ? 300 : 318, text: step.note, anchor: 'middle', tone: step.noteTone }] : [];
        return (
          <FlowDiagram
            width={720}
            height={336}
            nodes={nodes}
            edges={edges}
            notes={notes}
            packets={step.packets}
            active={step.active}
            stepKey={i}
            label="Six services around one shared orders table, then the same services with one owner of the orders data and events that feed copies."
          />
        );
      }}
    </AnimFrame>
  );
}
