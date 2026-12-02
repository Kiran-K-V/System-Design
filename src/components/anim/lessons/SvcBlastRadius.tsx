import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowNote, type FlowGroup, type Tone } from '../FlowDiagram';

type Shape = 'mono' | 'mod' | 'svc';
type Mod = 'co' | 're' | 'ca';

interface Step {
  caption: string;
  /** Tone per shape and module. Missing means default. */
  tones: Partial<Record<`${Shape}-${Mod}`, Tone>>;
  subs: Partial<Record<`${Shape}-${Mod}`, string>>;
  active?: string;
  /** Edge tone overrides, keyed "from>to". */
  edges?: Record<string, Tone>;
}

const allDown = (s: Shape): Step['tones'] => ({ [`${s}-co`]: 'bad', [`${s}-re`]: 'bad', [`${s}-ca`]: 'bad' });
const allDownSubs = (s: Shape): Step['subs'] => ({ [`${s}-co`]: 'down', [`${s}-re`]: 'down', [`${s}-ca`]: 'down' });

const leak: Step['tones'] = { 'mono-re': 'warn', 'mod-re': 'warn', 'svc-re': 'warn' };
const leakSubs: Step['subs'] = { 'mono-re': 'leaks memory', 'mod-re': 'leaks memory', 'svc-re': 'leaks memory' };

const steps: Step[] = [
  {
    caption:
      'One product, three shapes. Checkout, Reports and Catalog are the same three parts in each picture. Left: one program, and any part may call any other. Middle: one program, but each part is walled off and talks to the others only through a small public door. Right: three programs, three separate processes, that call each other over the network.',
    tones: {},
    subs: {},
  },
  {
    caption: 'A bug appears in Reports. It slowly eats memory and never gives it back (a memory leak). This is the same bug in all three shapes. Watch how far it reaches.',
    tones: leak,
    subs: leakSubs,
    active: 'mono-re',
  },
  {
    caption:
      'Monolith: all three parts share one process, and a process has one pool of memory. The leak starves Checkout and Catalog too. The operating system kills the whole process. Checkout is down because of a bug in Reports.',
    tones: { ...leak, ...allDown('mono') },
    subs: { ...leakSubs, ...allDownSubs('mono') },
    active: 'mono-re',
  },
  {
    caption:
      'Modular monolith: the walls stop other teams from reaching into Reports code, and that is a real gain. But a wall in code is not a wall in memory. It is still one process, so the leak still kills everything. The walls limit how code is tangled, not how a runtime fault spreads.',
    tones: { ...leak, ...allDown('mono'), ...allDown('mod') },
    subs: { ...leakSubs, ...allDownSubs('mono'), ...allDownSubs('mod') },
    active: 'mod-re',
  },
  {
    caption:
      'Microservices: Reports has its own process and its own memory. The leak kills only Reports. Checkout and Catalog keep serving. The size of the damage is set by where you drew the boundary.',
    tones: { ...allDown('mono'), ...allDown('mod'), 'svc-re': 'bad', 'svc-co': 'ok', 'svc-ca': 'ok' },
    subs: { ...allDownSubs('mono'), ...allDownSubs('mod'), 'svc-re': 'down', 'svc-co': 'serving', 'svc-ca': 'serving' },
    active: 'svc-re',
    edges: { 'svc-co>svc-re': 'bad' },
  },
  {
    caption:
      'There is a catch. Checkout still calls Reports over the network. If Checkout waits with no time limit, its own threads pile up behind the dead call, and the failure spreads anyway. A boundary only helps if the caller has a timeout and a fallback (the Failure Modes and Timeouts lessons).',
    tones: { ...allDown('mono'), ...allDown('mod'), 'svc-re': 'bad', 'svc-co': 'warn', 'svc-ca': 'ok' },
    subs: { ...allDownSubs('mono'), ...allDownSubs('mod'), 'svc-re': 'down', 'svc-co': 'waiting', 'svc-ca': 'serving' },
    active: 'svc-co',
    edges: { 'svc-co>svc-re': 'warn' },
  },
];

const X: Record<Shape, number> = { mono: 122, mod: 360, svc: 598 };
const Y: Record<Mod, number> = { co: 100, re: 190, ca: 280 };
const NAME: Record<Mod, string> = { co: 'Checkout', re: 'Reports', ca: 'Catalog' };

export default function SvcBlastRadius() {
  return (
    <AnimFrame title="One bug, three shapes: how far does it reach?" steps={steps} interval={4200}>
      {(i, step) => {
        const nodes: FlowNode[] = [];
        (['mono', 'mod', 'svc'] as Shape[]).forEach((s) =>
          (['co', 're', 'ca'] as Mod[]).forEach((m) => {
            const key = `${s}-${m}` as const;
            nodes.push({ id: key, x: X[s], y: Y[m], w: 140, h: 52, label: NAME[m], sub: step.subs[key], tone: step.tones[key] ?? 'default' });
          }),
        );
        const ed = (a: string, b: string, extra: Partial<FlowEdge> = {}): FlowEdge => ({
          from: a,
          to: b,
          head: 'both',
          tone: step.edges?.[`${a}>${b}`] ?? 'muted',
          ...extra,
        });
        const edges: FlowEdge[] = [
          // Monolith: any part calls any part, so draw the tangle.
          ed('mono-co', 'mono-re'),
          ed('mono-re', 'mono-ca'),
          ed('mono-co', 'mono-ca', { bend: -100 }),
          // Modular: calls only through the public door.
          ed('mod-co', 'mod-re', { dashed: true }),
          ed('mod-co', 'mod-ca', { dashed: true, bend: -100 }),
          // Services: calls cross the network.
          ed('svc-co', 'svc-re', { dashed: true }),
          ed('svc-co', 'svc-ca', { dashed: true, bend: -100 }),
        ];
        const groups: FlowGroup[] = [
          { x: 10, y: 40, w: 224, h: 290, label: 'one process' },
          { x: 248, y: 40, w: 224, h: 290, label: 'one process, walls inside' },
        ];
        const notes: FlowNote[] = [
          { x: 122, y: 18, text: 'Monolith', anchor: 'middle', size: 18, tone: 'default' },
          { x: 360, y: 18, text: 'Modular monolith', anchor: 'middle', size: 18, tone: 'default' },
          { x: 598, y: 18, text: 'Microservices', anchor: 'middle', size: 18, tone: 'default' },
          { x: 598, y: 56, text: 'three processes, network calls', anchor: 'middle', size: 14 },
        ];
        return (
          <FlowDiagram
            width={720}
            height={350}
            nodes={nodes}
            edges={edges}
            groups={groups}
            notes={notes}
            active={step.active ? [step.active] : []}
            stepKey={i}
            label="Checkout, Reports and Catalog drawn as a monolith, a modular monolith and microservices. A memory leak in Reports kills all three parts in the first two shapes and only Reports in the third."
          />
        );
      }}
    </AnimFrame>
  );
}
