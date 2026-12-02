import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowPacket, type Tone } from '../FlowDiagram';

/**
 * A made-up batch of 100 files moves through a migration pipeline.
 * The counts are a toy example so the flow is easy to follow. Real reported numbers are in the lesson text.
 */

const nodes: FlowNode[] = [
  { id: 'sites', x: 70, y: 150, w: 120, label: 'Call sites', sub: 'found by search' },
  { id: 'codemod', x: 215, y: 150, w: 120, label: 'Codemod', sub: 'fixed rules' },
  { id: 'model', x: 360, y: 150, w: 120, label: 'Model', sub: 'one file at a time' },
  { id: 'verify', x: 505, y: 150, w: 120, label: 'Verify', sub: 'build + tests' },
  { id: 'merged', x: 650, y: 150, w: 110, label: 'Reviewed', sub: 'small batches' },
  { id: 'people', x: 505, y: 290, w: 120, label: 'People', sub: 'hard files' },
  { id: 'retry', x: 330, y: 290, w: 130, label: 'Retry', sub: 'file + error text' },
];

const edges: FlowEdge[] = [
  { from: 'sites', to: 'codemod' },
  { from: 'codemod', to: 'model' },
  { from: 'model', to: 'verify' },
  { from: 'verify', to: 'retry', label: 'fail', labelAt: [14, -18], dashed: true },
  { from: 'retry', to: 'model', dashed: true },
  { from: 'verify', to: 'merged' },
  { from: 'verify', to: 'people', label: 'cap hit', labelAt: [34, 0], dashed: true },
  { from: 'people', to: 'merged', bend: -30 },
];

interface S {
  caption: string;
  line: string;
  count: string;
  active: string[];
  tones: Record<string, Tone>;
  packets?: FlowPacket[];
}

const steps: S[] = [
  {
    line: 'Step 1: find every site',
    count: 'Untouched 100 · Passing 0 · With people 0',
    active: ['sites'],
    tones: {},
    caption: 'A search, or a tool that reads code as a tree, lists every file that uses the old library. This step uses no model. You get a list you can count, and you can check it against the old library one more time at the end.',
  },
  {
    line: 'Step 2: the codemod does what rules can do',
    count: 'Untouched 40 · Rewritten by rule 60',
    active: ['codemod'],
    tones: { codemod: 'ok' },
    packets: [{ from: 'sites', to: 'codemod', label: '100' }],
    caption: 'A codemod is a small program that rewrites code by fixed rules, such as "rename this call and swap these two arguments". It treats the same pattern the same way every time, and a dry-run mode shows the result before anything is written. It cannot handle odd cases, so the rest move on.',
  },
  {
    line: 'Step 3: the model handles the odd ones',
    count: 'Rewritten by rule 60 · Rewritten by model 40',
    active: ['model'],
    tones: { codemod: 'ok', model: 'ok' },
    packets: [{ from: 'codemod', to: 'model', label: '40' }],
    caption: 'The model rewrites the leftover files one at a time. Each prompt holds one file, the old and new library rules, and an example. Small jobs keep each result easy to check, and one bad file does not hide inside a giant diff.',
  },
  {
    line: 'Step 4: verify every file',
    count: 'Passing 90 · Failing 10',
    active: ['verify'],
    tones: { codemod: 'ok', model: 'ok', verify: 'warn' },
    packets: [{ from: 'model', to: 'verify', label: '100' }],
    caption: 'Every changed file goes through the build and its tests, whoever changed it, a rule or the model. A file passes or fails. No one reads a summary that says "migrated". In this toy batch, 90 pass and 10 fail.',
  },
  {
    line: 'Step 5: retry with the error',
    count: 'Passing 96 · Failing 4',
    active: ['retry'],
    tones: { codemod: 'ok', model: 'warn', verify: 'warn', retry: 'warn' },
    packets: [{ from: 'verify', to: 'retry', label: '10', tone: 'warn' }, { from: 'retry', to: 'model', label: 'error', tone: 'warn', delay: 0.9 }],
    caption: 'Each failing file goes back to the model together with the exact error message and its own latest text. The model tries again, and the file is checked again. In this toy batch, 6 of the 10 get fixed. The rest fail again.',
  },
  {
    line: 'Step 6: stop retrying, send to people',
    count: 'Passing 96 · With people 4',
    active: ['people'],
    tones: { codemod: 'ok', model: 'ok', verify: 'ok', people: 'warn' },
    packets: [{ from: 'verify', to: 'people', label: '4', tone: 'warn' }],
    caption: 'A retry cap stops the loop, so a stubborn file cannot eat tokens forever. The last files go to an engineer. They are the hard cases, where a person should look anyway.',
  },
  {
    line: 'Step 7: ship in small batches behind review',
    count: 'Reviewed and merged 100 · every file passed the same checks',
    active: ['merged'],
    tones: { codemod: 'ok', model: 'ok', verify: 'ok', people: 'ok', merged: 'ok' },
    packets: [
      { from: 'verify', to: 'merged', label: '96', tone: 'ok' },
      { from: 'people', to: 'merged', label: '4', tone: 'ok', delay: 0.5 },
    ],
    caption: 'Passing files go out in small batches, each reviewed by the team that owns the code. Reviewers see a size they can read. Then you roll out the way you roll out any change: a little at a time, with a way back.',
  },
];

export default function Ai13MigrationPipeline() {
  return (
    <AnimFrame title="A migration pipeline: rules first, model second, checks on everything" steps={steps} interval={4200}>
      {(i, s) => (
        <FlowDiagram
          width={720}
          height={380}
          nodes={nodes.map((n) => ({ ...n, tone: s.tones[n.id] }))}
          edges={edges}
          notes={[
            { x: 24, y: 24, text: s.line, size: 16, tone: 'accent' },
            { x: 24, y: 360, text: `Toy batch of 100 files. ${s.count}`, size: 14 },
          ]}
          active={s.active}
          packets={s.packets}
          stepKey={i}
          label="A batch of files moves through search, a codemod, a model, a build and test check, a retry loop, a human queue and review"
        />
      )}
    </AnimFrame>
  );
}
