import { DesignCompare, type CompareVariant } from '../DesignBuild';
import type { FlowEdge, FlowNode } from '../FlowDiagram';

/**
 * One schema change against a busy table, run twice: without and with a lock timeout.
 * The two-second timeout is an example value, not a recommendation.
 */

const nodes = (): FlowNode[] => [
  { id: 'report', x: 120, y: 110, w: 150, label: 'Report query', sub: 'long SELECT' },
  { id: 'alter', x: 120, y: 260, w: 150, label: 'Migration', sub: 'ALTER TABLE' },
  { id: 'table', x: 370, y: 185, w: 150, h: 90, shape: 'db', label: 'Orders table' },
  { id: 'checkout', x: 610, y: 185, w: 150, label: 'Checkout', sub: 'new requests' },
];

const edges: FlowEdge[] = [
  { from: 'report', to: 'table' },
  { from: 'alter', to: 'table' },
  { from: 'checkout', to: 'table' },
];

const note = (text: string, tone: FlowNode['tone']) => ({ x: 360, y: 362, text, anchor: 'middle' as const, size: 16, tone });
const tag = (text: string) => ({ x: 24, y: 24, text, anchor: 'start' as const, size: 16, tone: 'accent' as FlowNode['tone'] });

const variants: CompareVariant[] = [
  {
    id: 'unsafe',
    label: 'No lock timeout',
    nodes: nodes(),
    edges,
    steps: [
      {
        notes: [tag('Normal traffic'), note('The report holds a read lock. Checkout still works.', 'muted')],
        caption: 'A slow report is reading the orders table. It holds a read lock, which is a flag that says "someone is reading". Other readers and writers share the table with it, so checkout runs normally.',
        active: ['report'],
        packets: [{ from: 'checkout', to: 'table', label: 'order', tone: 'ok' }],
        tones: { report: 'ok' },
      },
      {
        notes: [tag('The migration arrives'), note('ALTER TABLE needs the strictest lock. It waits for the report.', 'warn')],
        caption: 'The migration, an AI-written ALTER TABLE, arrives. Most forms of it need the strictest table lock, which no other query may share. The report holds a lock, so the migration waits in line.',
        active: ['alter'],
        packets: [{ from: 'alter', to: 'table', label: 'ALTER', tone: 'warn' }],
        tones: { report: 'ok', alter: 'warn' },
      },
      {
        notes: [tag('The line grows'), note('New checkout queries line up behind the waiting migration.', 'bad')],
        caption: 'A checkout query arrives. It would normally share the table with the report. But the waiting migration is ahead of it in line, and the migration blocks everything. So checkout waits too. Teams that run PostgreSQL describe this as other statements being stuck behind the migration.',
        active: ['checkout'],
        packets: [{ from: 'checkout', to: 'table', label: 'order', tone: 'bad' }],
        tones: { report: 'ok', alter: 'warn', checkout: 'bad' },
      },
      {
        notes: [tag('Checkout is down'), note('Every request holds a connection while it waits. The pool is full.', 'bad')],
        caption: 'Each waiting request holds a database connection. Soon every connection is taken by a request that cannot move. New checkout requests time out. The migration did no work yet. The outage came from waiting.',
        active: ['table'],
        tones: { report: 'ok', alter: 'warn', checkout: 'bad', table: 'bad' },
      },
      {
        notes: [tag('Minutes later'), note('The report ends. The migration runs fast. The line drains.', 'ok')],
        caption: 'When the report finally ends, the migration gets its lock, finishes in a moment, and the line drains. The change itself was quick and correct. The cost was every checkout in the gap.',
        active: ['alter'],
        packets: [{ from: 'alter', to: 'table', label: 'done', tone: 'ok' }],
        tones: { report: 'muted', alter: 'ok', checkout: 'warn' },
      },
    ],
  },
  {
    id: 'safe',
    label: 'With lock timeout',
    nodes: nodes(),
    edges,
    steps: [
      {
        notes: [tag('Same start'), note('The same slow report holds a read lock. Checkout works.', 'muted')],
        caption: 'The same slow report is running. This time the migration script starts with a lock timeout: a rule that says "if you cannot get your lock within a few seconds, give up". The 2 seconds here is only an example.',
        active: ['report'],
        packets: [{ from: 'checkout', to: 'table', label: 'order', tone: 'ok' }],
        tones: { report: 'ok' },
      },
      {
        notes: [tag('The migration waits, briefly'), note('Waiting for the lock. The timer is running.', 'warn')],
        caption: 'The migration asks for its lock and waits. Checkout queries behind it also wait. But the wait has a limit, so the pause is short.',
        active: ['alter'],
        packets: [{ from: 'alter', to: 'table', label: 'ALTER', tone: 'warn' }],
        tones: { report: 'ok', alter: 'warn', checkout: 'warn' },
      },
      {
        notes: [tag('The timer runs out'), note('The migration fails fast. Checkout drains at once.', 'ok')],
        caption: 'The timer runs out. The database cancels the migration with an error. The line behind it is free again, and checkout continues. A failed migration is annoying. A checkout outage is not.',
        active: ['alter'],
        tones: { report: 'ok', alter: 'bad', checkout: 'ok' },
        packets: [{ from: 'checkout', to: 'table', label: 'order', tone: 'ok' }],
      },
      {
        notes: [tag('Retry in a quiet moment'), note('No long query now. The lock is taken for a moment.', 'ok')],
        caption: 'The deploy script retries later, or you run it at a quiet time. The report is gone, so the migration gets its lock at once, finishes, and lets go. Checkout never noticed.',
        active: ['alter'],
        packets: [{ from: 'alter', to: 'table', label: 'done', tone: 'ok' }],
        tones: { report: 'muted', alter: 'ok', checkout: 'ok' },
      },
      {
        notes: [tag('Adding an index'), note('CREATE INDEX CONCURRENTLY: writes keep flowing. It takes longer.', 'ok')],
        caption: 'Adding an index to a big table has its own safe form. A normal index build blocks writes until it finishes. The CONCURRENTLY form does not, so checkout keeps writing. It costs more time and extra work, and it can leave a broken index behind that you must drop and retry.',
        active: ['table'],
        packets: [{ from: 'checkout', to: 'table', label: 'order', tone: 'ok' }],
        tones: { alter: 'ok', checkout: 'ok', report: 'muted' },
      },
    ],
  },
];

export default function Ai13LockQueue() {
  return (
    <DesignCompare
      title="A schema change meets a busy table"
      prompt="Migration:"
      variants={variants}
      height={400}
      label="A schema change waits for a lock behind a slow query and blocks checkout, then the same change with a lock timeout gives up and checkout continues"
    />
  );
}
