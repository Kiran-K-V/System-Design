import SimPlayer from '../SimPlayer';
import { Seg } from './CacheWidgetFrame';
import ScaleView from './ScaleView';
import { act, nextEventAt, run, type Signal } from './scaleSim.ts';
import { describe, freeWorld, SCENES } from './scaleScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };
const TRAFFIC = [
  { id: 'normal', label: 'Normal traffic' },
  { id: 'spike', label: 'Spike' },
];
const PARTNER = [
  { id: 'fast', label: 'Partner fast' },
  { id: 'slow', label: 'Partner slow' },
];
const SIGNAL: { id: Signal; label: string }[] = [
  { id: 'cpu', label: 'Scale on CPU' },
  { id: 'queue', label: 'Scale on queue depth' },
];

export default function ScaleLive() {
  return (
    <SimPlayer
      title="Autoscaling, live"
      model={MODEL}
      msPerSec={6000}
      describe={describe}
      legend="Top: jobs arrive and wait in the queue. Middle: pods, each with 4 slots and a CPU bar with a mark at the 60% target. Amber dots are jobs that arrive or wait. In a pod, a solid dot is a job that uses the CPU, and a hollow ring is a job that waits for a slow partner and uses little CPU. The fill that rises in a slot is the progress of its job, grey when the job mostly waits. Dashed places are pods that do not exist, up to a maximum of 8 (minimum 3).
        Example values: the autoscaler checks every 15 s and adds at most 4 pods (or doubles them) per check, a new pod needs about 45 s, a job takes about 16 s of CPU work (48 s in all with the slow partner), and pods are removed only after 5 minutes of lower need. The queue holds up to 99 jobs. Left out: finding room on a node, adding nodes, and the delay in collecting metrics. At 1x, time runs 6 times faster than real time."
      controls={({ now, act }) => (
        <>
          <Seg label="Traffic" value={now.spike ? 'spike' : 'normal'} options={TRAFFIC} onChange={(v) => act({ type: 'spike', on: v === 'spike' })} />
          <Seg label="Partner service" value={now.slow ? 'slow' : 'fast'} options={PARTNER} onChange={(v) => act({ type: 'slow', on: v === 'slow' })} />
          <Seg label="Autoscaler signal" value={now.signal} options={SIGNAL} onChange={(signal) => act({ type: 'signal', signal })} />
        </>
      )}
    >
      {({ now, narrow }) => <ScaleView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
