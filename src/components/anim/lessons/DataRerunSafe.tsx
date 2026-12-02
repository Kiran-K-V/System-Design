import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowPacket, type Tone } from '../FlowDiagram';

/** A nightly payout job crashes half way and is run again. Appending pays twice. Write to a temporary path, then swap. */

interface Step {
  caption: string;
  safe: boolean;
  active: string[];
  packets: FlowPacket[];
  job?: string;
  jobTone?: Tone;
  temp?: string;
  tempTone?: Tone;
  final: string;
  finalTone?: Tone;
}

const STEPS: Step[] = [
  { caption: 'The wrong way. The payout job appends each seller\'s payout straight into the final table for the day. Halfway through, the machine dies. The final table now holds half of the payouts.', safe: false, active: ['job', 'final'], packets: [{ from: 'job', to: 'final', label: 'payouts' }], job: 'crashed', jobTone: 'bad', final: 'half the sellers', finalTone: 'warn' },
  { caption: 'An operator starts the job again. It appends every payout, so the sellers who were already in the table appear twice. They would be paid twice. Appending is not safe to repeat.', safe: false, active: ['job', 'final'], packets: [{ from: 'job', to: 'final', label: 'all payouts' }], job: 'rerun', final: 'some sellers twice', finalTone: 'bad' },
  { caption: 'The safe way. The job writes its output to a temporary path that nobody reads. The final path for the day is still empty, and readers still see nothing from this run.', safe: true, active: ['job', 'temp'], packets: [{ from: 'job', to: 'temp', label: 'payouts' }], job: 'run 1', temp: 'writing', final: 'empty', finalTone: 'muted' },
  { caption: 'The job crashes half way again. The temporary path holds partial files. The final path is unchanged, so nothing wrong was published. The partial files are junk to be deleted.', safe: true, active: ['job'], packets: [], job: 'crashed', jobTone: 'bad', temp: 'partial files', tempTone: 'warn', final: 'empty', finalTone: 'muted' },
  { caption: 'The rerun writes everything to a fresh temporary path. It does not care what the first run left behind. This works because the job gives the same output for the same input, so running it twice means one correct result.', safe: true, active: ['job', 'temp'], packets: [{ from: 'job', to: 'temp', label: 'all payouts' }], job: 'run 2', temp: 'complete', tempTone: 'ok', final: 'empty', finalTone: 'muted' },
  { caption: 'Only after the job finishes does it publish, with one rename or swap that puts the complete output in the final path. Readers see nothing, or everything. There is no state in between.', safe: true, active: ['temp', 'final'], packets: [{ from: 'temp', to: 'final', label: 'swap' }], job: 'done', temp: 'moved', final: 'complete', finalTone: 'ok' },
];

export default function DataRerunSafe() {
  return (
    <AnimFrame title="Rerunning a failed job: append or write then swap" steps={STEPS} interval={5200}>
      {(i, s) => {
        const nodes: FlowNode[] = [
          { id: 'job', x: 90, y: 130, w: 120, h: 64, label: 'Payout job', sub: s.job, tone: s.jobTone },
          { id: 'final', x: 620, y: 130, w: 160, h: 84, shape: 'db', label: 'Final path', sub: s.final, tone: s.finalTone },
        ];
        const edges: FlowEdge[] = [];
        if (s.safe) {
          nodes.push({ id: 'temp', x: 350, y: 52, w: 160, h: 70, shape: 'dashed', label: 'Temp path', sub: s.temp, tone: s.tempTone });
          edges.push({ from: 'job', to: 'temp' }, { from: 'temp', to: 'final' });
        } else {
          edges.push({ from: 'job', to: 'final' });
        }
        return <FlowDiagram width={720} height={210} nodes={nodes} edges={edges} active={s.active} packets={s.packets} stepKey={i} label="A payout job either appends to the final path or writes to a temporary path and swaps it in." />;
      }}
    </AnimFrame>
  );
}
