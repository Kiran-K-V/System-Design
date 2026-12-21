import DesignBuild, { type BuildEdge, type BuildNode, type BuildStep } from '../DesignBuild';

/** Helpdesk fine-tune case: the high-level design grows one requirement at a time. */

const nodes: BuildNode[] = [
  { id: 'app', x: 90, y: 70, w: 120, label: 'Helpdesk app', sub: 'tickets, drafts', step: 0 },
  { id: 'hosted', x: 250, y: 70, w: 130, label: 'Hosted model', sub: 'baseline', step: 0 },
  { id: 'traces', x: 410, y: 70, w: 130, h: 80, label: 'Trace store', sub: 'release id', shape: 'db', step: 0 },
  { id: 'golden', x: 410, y: 200, w: 130, h: 80, label: 'Golden sets', sub: 'frozen, sliced', shape: 'db', step: 1 },
  { id: 'pipe', x: 570, y: 200, w: 130, label: 'Data pipeline', sub: 'scrub, filter', step: 2 },
  { id: 'train', x: 570, y: 330, w: 130, label: 'Training jobs', sub: 'SFT, RFT, DPO', step: 3 },
  { id: 'reg', x: 410, y: 330, w: 130, h: 80, label: 'Registry', sub: 'adapter versions', shape: 'db', step: 3 },
  { id: 'gate', x: 250, y: 330, w: 130, label: 'Eval gate', sub: 'report or refuse', step: 4 },
  { id: 'serve', x: 250, y: 200, w: 130, label: 'Serving', sub: 'base + adapters', step: 5 },
  { id: 'roll', x: 76, y: 200, w: 104, label: 'Rollout', sub: 'canary, undo', step: 6 },
  { id: 'fb', x: 570, y: 70, w: 130, label: 'Feedback', sub: 'edits, sends', step: 7 },
];

const edges: BuildEdge[] = [
  { from: 'app', to: 'hosted', head: 'both', step: 0 },
  { from: 'hosted', to: 'traces', step: 0 },
  { from: 'traces', to: 'golden', step: 1 },
  { from: 'traces', to: 'pipe', step: 2 },
  { from: 'pipe', to: 'train', step: 3 },
  { from: 'train', to: 'reg', step: 3 },
  { from: 'reg', to: 'gate', step: 4 },
  { from: 'golden', to: 'gate', step: 4 },
  { from: 'gate', to: 'serve', step: 5 },
  { from: 'app', to: 'serve', head: 'both', step: 5 },
  { from: 'serve', to: 'traces', step: 5 },
  { from: 'roll', to: 'serve', label: 'share', labelAt: [0, -18], step: 6 },
  { from: 'fb', to: 'traces', step: 7 },
];

const steps: BuildStep[] = [
  {
    req: 'R0: keep the baseline, log everything',
    caption: 'The hosted model keeps serving. Every call writes a trace with the ticket, the draft, what the agent did, and the final queue. The traces are the raw material for every later step.',
    packets: [{ from: 'app', to: 'hosted', label: 'ticket' }, { from: 'hosted', to: 'traces', label: 'log', delay: 0.9 }],
  },
  {
    req: 'R1: set the bar before any training',
    caption: 'The team cuts the golden sets from the newest traces, by queue, language, and rare intent. Nothing that trains will ever read them. The hosted model runs on them first. That run is the baseline report.',
    packets: [{ from: 'traces', to: 'golden', label: 'cut' }],
  },
  {
    req: 'R2: clean, versioned data',
    caption: 'Older traces enter the data pipeline. It scrubs personal data, removes near-duplicates, drops rows that quote a retired policy, and splits by cluster. Each run writes a dataset version with a manifest.',
    packets: [{ from: 'traces', to: 'pipe', label: 'older rows' }],
  },
  {
    req: 'R3: one method per signal',
    caption: 'Training jobs read a dataset version. SFT comes first for both tasks. Routing then gets reinforcement fine-tuning with a code grader. Drafts get DPO on edit pairs. Each job writes an adapter version to the registry.',
    packets: [{ from: 'pipe', to: 'train', label: 'dataset v2' }, { from: 'train', to: 'reg', label: 'adapter', delay: 0.9 }],
  },
  {
    req: 'R4: nothing ships without a report',
    caption: 'The gate runs the adapter on the golden sets, by slice, and on the guard sets. It writes an EvalReport. Without a passing report, promote refuses. The baseline report is the number to beat.',
    packets: [{ from: 'reg', to: 'gate', label: 'adapter' }, { from: 'golden', to: 'gate', label: 'tests', delay: 0.9 }],
  },
  {
    req: 'R5: cheaper and faster at serving',
    caption: 'Both tasks run as adapters on one small base model with a short prompt. The app calls serving. Serving logs to the same trace store, so a release id on each trace works for both paths.',
    packets: [{ from: 'gate', to: 'serve', label: 'approved' }, { from: 'app', to: 'serve', label: 'ticket', delay: 0.9 }],
  },
  {
    req: 'R6: ship in steps, undo in one move',
    caption: 'The rollout service sets what share of live traffic reaches the adapters. It starts in shadow, then a small share. Rollback sets the share to zero. The hosted path is still wired in, so traffic has a place to go.',
    active: ['roll'],
  },
  {
    req: 'R7: learn from use, and keep the loop safe',
    caption: 'Agent edits and sends join the traces. The data pipeline reads them for the next dataset version. Signals choose what to look at. Filters, checks, and people decide what is true. Each new version meets the same gate.',
    packets: [{ from: 'fb', to: 'traces', label: 'edit, send' }],
  },
];

export default function Ai11CaseBuild() {
  return <DesignBuild title="Helpdesk fine-tune, built up" steps={steps} nodes={nodes} edges={edges} height={400} label="Helpdesk fine-tune architecture growing from a hosted baseline to a gated, versioned adapter pipeline with a feedback loop" />;
}
