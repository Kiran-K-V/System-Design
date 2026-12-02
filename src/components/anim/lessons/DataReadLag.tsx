import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowPacket, type Tone } from '../FlowDiagram';

/** A write lands in the event log. The read side updates later, so an early read is stale. */

interface Step {
  caption: string;
  active: string[];
  packets: FlowPacket[];
  log: string;
  proj: string;
  read: string;
  readTone?: Tone;
}

const STEPS: Step[] = [
  { caption: 'A quiet moment. The event log holds events up to 6. The projection (the program that builds the read view) has read them all. The read view says the balance is ₹300.', active: [], packets: [], log: 'up to event 6', proj: 'caught up', read: '₹300' },
  { caption: 'The user adds ₹200. The write side checks the rules and appends event 7 to the log. The app can say "done" now. The write is safe, but nothing has told the read view yet.', active: ['app', 'log'], packets: [{ from: 'app', to: 'log', label: 'add ₹200' }], log: 'up to event 7', proj: 'caught up to 6', read: '₹300' },
  { caption: 'The projection starts to pick up event 7, and it takes some time. Meanwhile the user opens the balance page. The query goes to the read view, which still says ₹300. The user thinks the money is missing.', active: ['read'], packets: [{ from: 'log', to: 'proj', label: 'event 7' }, { from: 'app', to: 'read', label: 'balance?', delay: 0.2 }], log: 'up to event 7', proj: 'reading 7', read: '₹300 (stale)', readTone: 'warn' },
  { caption: 'The projection finishes and updates the read view. A refresh now shows ₹500. No data was lost. The read side was only behind. Engineers call this eventual consistency: given time and no new writes, the views catch up.', active: ['read'], packets: [{ from: 'proj', to: 'read', label: 'set ₹500' }], log: 'up to event 7', proj: 'caught up to 7', read: '₹500', readTone: 'ok' },
  { caption: 'A fix for the page that just wrote. The app keeps the event number from its write (7). Its next read says "answer only from event 7 or later". The read side waits until the projection reaches 7, or the app asks the write side directly. Other users may still see old data for a moment.', active: ['app', 'read'], packets: [{ from: 'app', to: 'read', label: 'need event 7+' }], log: 'up to event 7', proj: 'reading 7', read: 'holds until 7', readTone: 'accent' },
];

const EDGES: FlowEdge[] = [
  { from: 'app', to: 'log', label: 'command', labelAt: [-34, -14] },
  { from: 'log', to: 'proj' },
  { from: 'proj', to: 'read', label: 'update', labelAt: [34, -14] },
  { from: 'app', to: 'read', label: 'query', labelAt: [0, 16] },
];

export default function DataReadLag() {
  return (
    <AnimFrame title="The read side lags the write side" steps={STEPS} interval={5200}>
      {(i, s) => {
        const nodes: FlowNode[] = [
          { id: 'app', x: 80, y: 160, w: 110, h: 60, label: 'App' },
          { id: 'log', x: 260, y: 64, w: 150, h: 84, shape: 'db', label: 'Event log', sub: s.log },
          { id: 'proj', x: 450, y: 64, w: 140, h: 64, label: 'Projection', sub: s.proj },
          { id: 'read', x: 630, y: 160, w: 150, h: 84, shape: 'db', label: 'Read view', sub: s.read, tone: s.readTone },
        ];
        return <FlowDiagram width={720} height={230} nodes={nodes} edges={EDGES} active={s.active} packets={s.packets} stepKey={i} label="An app sends a command to an event log. A projection updates a read view later, so a query can return stale data." />;
      }}
    </AnimFrame>
  );
}
