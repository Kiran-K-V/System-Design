import SimPlayer, { simButton } from '../SimPlayer';
import { Seg } from './CacheWidgetFrame';
import BatchView from './BatchView';
import { QUEUE_MAX, act, nextEventAt, run, type Prompting } from './batchSim.ts';
import { SCENES, describe, freeWorld } from './batchScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };
const PROMPTING: { id: Prompting; label: string }[] = [
  { id: 'whole', label: 'Whole prompt' },
  { id: 'chunked', label: 'In chunks' },
];

export default function BatchLive() {
  return (
    <SimPlayer
      title="Continuous batching, live"
      model={MODEL}
      msPerSec={50}
      describe={describe}
      legend="Each column is one iteration. Its width is its time in ms. A small cell is one token, and a round cell is the last one. A wide block is prompt tokens that the GPU reads. A crossed cell is wasted work for a finished request.
        The values are examples: 40 ms per iteration, plus 10 ms per prompt token and 4 ms per answer token. The scheduler turn between two columns takes 44 ms here, far longer than in a real server. One word stands for one token. At 1x, time runs 20 times slower than real time."
      controls={({ now, act }) => (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={simButton} disabled={now.queue.length >= QUEUE_MAX} onClick={() => act({ type: 'short' })}>
            Send a short request
          </button>
          <button type="button" className={simButton} disabled={now.queue.length >= QUEUE_MAX} onClick={() => act({ type: 'long' })}>
            Drop in a long prompt
          </button>
          <Seg label="How a prompt is read" value={now.prompting} options={PROMPTING} onChange={(to) => act({ type: 'prompting', to })} />
        </div>
      )}
    >
      {({ now, narrow }) => <BatchView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
