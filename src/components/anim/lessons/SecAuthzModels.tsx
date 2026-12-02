import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

type Lane = 'idle' | 'active' | 'done' | 'late';

interface Step {
  caption: string;
  /** State of the RBAC, ABAC and ReBAC lanes, in that order. */
  lanes: [Lane, Lane, Lane];
  /** Document the request is about. */
  doc: '1042' | '1043';
  notes: [string, string, string];
  noteTones: [Tone, Tone, Tone];
  packets: FlowPacket[];
}

const none = (): [string, string, string] => ['', '', ''];
const plain = (): [Tone, Tone, Tone] => ['muted', 'muted', 'muted'];

const steps: Step[] = [
  {
    caption:
      'Asha works at a bank branch in Pune. She asks to read document 1042. Three teams could build the permission check three ways. Each way keeps different facts. Follow the same request down each lane.',
    lanes: ['idle', 'idle', 'idle'],
    doc: '1042',
    notes: none(),
    noteTones: plain(),
    packets: [],
  },
  {
    caption:
      'Role-based (RBAC): the check looks up Asha’s role, accountant. Then it looks up what that role may read. Document 1042 is on the role’s list, so the answer is yes. The check never looked at Asha herself, only at her job title.',
    lanes: ['active', 'idle', 'idle'],
    doc: '1042',
    notes: ['allow', '', ''],
    noteTones: ['ok', 'muted', 'muted'],
    packets: [
      { from: 'r1', to: 'r2', label: 'role?' },
      { from: 'r2', to: 'r3', label: 'list?', delay: 0.9 },
    ],
  },
  {
    caption:
      'Attribute-based (ABAC): the check compares facts. Asha’s branch is Pune. The document’s branch is Pune. The rule says same branch, during work hours. Both facts match and it is 11 am, so the answer is yes. No list of people or documents was needed.',
    lanes: ['done', 'active', 'idle'],
    doc: '1042',
    notes: ['allow', 'allow', ''],
    noteTones: ['ok', 'ok', 'muted'],
    packets: [
      { from: 'a1', to: 'a2', label: 'Pune' },
      { from: 'a3', to: 'a2', label: 'Pune', delay: 0.3 },
    ],
  },
  {
    caption:
      'Relationship-based (ReBAC): the check searches for a path. Asha is a member of the Finance group. Finance may edit folder Q3. Document 1042 sits inside folder Q3. A path exists from Asha to the document, so the answer is yes.',
    lanes: ['done', 'done', 'active'],
    doc: '1042',
    notes: ['allow', 'allow', 'allow'],
    noteTones: ['ok', 'ok', 'ok'],
    packets: [
      { from: 'g1', to: 'g2', label: 'member' },
      { from: 'g2', to: 'g3', label: 'editor', delay: 0.8 },
      { from: 'g3', to: 'g4', label: 'holds', delay: 1.6 },
    ],
  },
  {
    caption:
      'Next day, someone adds document 1043 to the Q3 folder. RBAC: the role’s list does not name 1043, so someone must edit the list. ABAC: the new document carries the branch Pune, so the rule already covers it. ReBAC: one new link, 1043 inside Q3, and every Q3 reader gets access.',
    lanes: ['late', 'late', 'late'],
    doc: '1043',
    notes: ['edit the list first', 'covered by the rule', 'one new link'],
    noteTones: ['warn', 'ok', 'ok'],
    packets: [],
  },
];

const W = 720;
const H = 400;
const TOPS = [12, 140, 268];
const GH = 112;
const cy = (lane: number) => TOPS[lane] + 68;

function buildNodes(s: Step): FlowNode[] {
  const nodeTone = (lane: number): Tone => {
    const st = s.lanes[lane];
    if (st === 'idle') return s.lanes.some((l) => l === 'active') ? 'muted' : 'default';
    if (st === 'done') return 'muted';
    return 'default';
  };
  const withTone = (n: FlowNode, lane: number): FlowNode => ({ ...n, tone: n.tone ?? nodeTone(lane) });
  const doc = `Doc ${s.doc}`;
  const newDoc = s.doc === '1043';
  const lastRbac: Tone | undefined = newDoc ? 'warn' : undefined;
  const lastOk: Tone | undefined = newDoc ? 'ok' : undefined;
  return [
    withTone({ id: 'r1', x: 110, y: cy(0), w: 160, h: 56, label: 'Asha', sub: 'user' }, 0),
    withTone({ id: 'r2', x: 360, y: cy(0), w: 160, h: 56, label: 'accountant', sub: 'her role' }, 0),
    withTone({ id: 'r3', x: 610, y: cy(0), w: 160, h: 56, label: newDoc ? doc : 'May read', sub: newDoc ? 'not on the list' : 'docs on its list', tone: lastRbac }, 0),

    withTone({ id: 'a1', x: 110, y: cy(1), w: 160, h: 56, label: 'Asha', sub: 'branch: Pune' }, 1),
    withTone({ id: 'a2', x: 360, y: cy(1), w: 200, h: 56, label: 'Rule', sub: 'same branch, work hours' }, 1),
    withTone({ id: 'a3', x: 610, y: cy(1), w: 160, h: 56, label: doc, sub: 'branch: Pune', tone: lastOk }, 1),

    withTone({ id: 'g1', x: 95, y: cy(2), w: 100, h: 56, label: 'Asha', sub: 'user' }, 2),
    withTone({ id: 'g2', x: 265, y: cy(2), w: 100, h: 56, label: 'Finance', sub: 'group' }, 2),
    withTone({ id: 'g3', x: 435, y: cy(2), w: 100, h: 56, label: 'Folder Q3', sub: 'folder' }, 2),
    withTone({ id: 'g4', x: 605, y: cy(2), w: 100, h: 56, label: doc, sub: 'document', tone: lastOk }, 2),
  ];
}

const edges: FlowEdge[] = [
  { from: 'r1', to: 'r2', label: 'has', labelAt: [0, 20] },
  { from: 'r2', to: 'r3', label: 'allows', labelAt: [0, 20] },
  { from: 'a1', to: 'a2', label: 'compare', labelAt: [0, 20] },
  { from: 'a3', to: 'a2', label: 'compare', labelAt: [0, 20] },
  { from: 'g1', to: 'g2', label: 'member', labelAt: [0, 20] },
  { from: 'g2', to: 'g3', label: 'editor', labelAt: [0, 20] },
  { from: 'g3', to: 'g4', label: 'holds', labelAt: [0, 20] },
];

const groups = [
  { x: 12, y: TOPS[0], w: 696, h: GH, label: 'RBAC: look up the role' },
  { x: 12, y: TOPS[1], w: 696, h: GH, label: 'ABAC: compare attributes' },
  { x: 12, y: TOPS[2], w: 696, h: GH, label: 'ReBAC: follow relationships' },
];

export default function SecAuthzModels() {
  return (
    <AnimFrame title="One request, three ways to decide" steps={steps} interval={5200}>
      {(i, s) => {
        const notes: FlowNote[] = s.notes.map((text, lane) => ({
          x: 696,
          y: TOPS[lane] + 16,
          text,
          anchor: 'end' as const,
          size: 16,
          tone: s.noteTones[lane],
        }));
        const active = s.lanes.flatMap((st, lane) => (st === 'active' ? ['r', 'a', 'g'][lane] : [])).flatMap((p) => (p === 'g' ? ['g1', 'g2', 'g3', 'g4'] : p === 'a' ? ['a1', 'a2', 'a3'] : ['r1', 'r2', 'r3']));
        return (
          <FlowDiagram
            width={W}
            height={H}
            nodes={buildNodes(s)}
            edges={edges}
            groups={groups}
            notes={notes.filter((n) => n.text)}
            packets={s.packets}
            active={active}
            stepKey={i}
            label="Three permission checks for one request: a role lookup, an attribute comparison, and a relationship walk"
          />
        );
      }}
    </AnimFrame>
  );
}
