import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowPacket, type Tone } from '../FlowDiagram';

/** Move the dashboard off the production database: copy changes out, query the copy. */

interface Step {
  caption: string;
  active: string[];
  packets: FlowPacket[];
  nodes: ('cdc' | 'wh')[];
  edges: FlowEdge[];
  primary?: string;
  primaryTone?: Tone;
}

const STEPS: Step[] = [
  {
    caption: 'Before. Checkout and the dashboard both use the production database. The dashboard query reads millions of rows. Checkout queries wait in line behind it, and every buyer feels the slowdown.',
    active: ['dash', 'checkout'],
    packets: [{ from: 'dash', to: 'db', label: 'big scan', tone: 'bad' }, { from: 'checkout', to: 'db', label: 'order', delay: 0.3 }],
    nodes: [],
    edges: [{ from: 'checkout', to: 'db' }, { from: 'dash', to: 'db', tone: 'bad' }],
    primary: 'slow',
    primaryTone: 'bad',
  },
  {
    caption: 'A change data capture reader follows the database log and picks up each committed change. It costs the database almost nothing, because the log is written anyway. The dashboard is not involved yet.',
    active: ['cdc'],
    packets: [{ from: 'db', to: 'cdc', label: 'changes' }],
    nodes: ['cdc'],
    edges: [{ from: 'checkout', to: 'db' }, { from: 'db', to: 'cdc' }],
    primary: 'checkout only',
    primaryTone: 'ok',
  },
  {
    caption: 'The changes are loaded into a column store in batches. A batch means many rows are written together. Column stores like large batch inserts. They do not like one row at a time.',
    active: ['wh'],
    packets: [{ from: 'cdc', to: 'wh', label: 'batch' }],
    nodes: ['cdc', 'wh'],
    edges: [{ from: 'checkout', to: 'db' }, { from: 'db', to: 'cdc' }, { from: 'cdc', to: 'wh' }],
    primary: 'checkout only',
    primaryTone: 'ok',
  },
  {
    caption: 'The dashboard now queries the column store. The big scan reads two columns from the copy. Checkout has the database to itself. The price: the dashboard is a little behind, by as long as one load cycle.',
    active: ['dash', 'wh'],
    packets: [{ from: 'dash', to: 'wh' }],
    nodes: ['cdc', 'wh'],
    edges: [{ from: 'checkout', to: 'db' }, { from: 'db', to: 'cdc' }, { from: 'cdc', to: 'wh' }, { from: 'dash', to: 'wh' }],
    primary: 'checkout only',
    primaryTone: 'ok',
  },
];

export default function DataAnalyticsFlow() {
  return (
    <AnimFrame title="Moving the dashboard off the production database" steps={STEPS} interval={5000}>
      {(i, s) => {
        const nodes: FlowNode[] = [
          { id: 'checkout', x: 80, y: 64, w: 120, h: 60, label: 'Checkout' },
          { id: 'db', x: 270, y: 120, w: 160, h: 84, shape: 'db', label: 'Primary', sub: s.primary, tone: s.primaryTone },
          { id: 'dash', x: 630, y: 230, w: 120, h: 60, label: 'Dashboard' },
        ];
        if (s.nodes.includes('cdc')) nodes.push({ id: 'cdc', x: 450, y: 64, w: 130, h: 60, label: 'CDC reader' });
        if (s.nodes.includes('wh')) nodes.push({ id: 'wh', x: 630, y: 120, w: 140, h: 84, shape: 'db', label: 'Column store' });
        return <FlowDiagram width={720} height={280} nodes={nodes} edges={s.edges} active={s.active} packets={s.packets} stepKey={i} label="A dashboard first queries the production database, then queries a column store fed by change data capture." />;
      }}
    </AnimFrame>
  );
}
