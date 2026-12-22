import SimPlayer, { simButton } from '../SimPlayer';
import { Seg } from './CacheWidgetFrame';
import { POLICIES } from './relRetry.ts';
import RetryLanes from './RetryLanes';
import { act, nextEventAt, run } from './retrySim.ts';
import { describe, freeWorld, SCENES } from './retryScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };
const BUDGET = [
  { id: 'off', label: 'No retry budget' },
  { id: 'on', label: 'Budget: 10%' },
];

export default function RetryLive() {
  return (
    <SimPlayer
      title="Retry storm, live"
      model={MODEL}
      msPerSec={200}
      describe={describe}
      legend="Left: clients. A dot that fills up is a client waiting to retry. Middle: calls on their way, then the queue. A hollow dot in the queue is a call whose client already gave up. Bars: calls that reach the server in each 100 ms, new calls at the bottom and retries on top.
        This is a small model with example values: the server needs 25 ms per call, the first wait is based on 200 ms, and random waits repeat on every run. At 1x, time runs 5 times slower than real time."
      controls={({ now, act }) => {
        const { rules, trouble } = now.lanes[0];
        return (
          <>
            <button type="button" className={simButton} disabled={trouble !== null} onClick={() => act({ type: 'freeze' })}>
              Freeze the server for 1 second
            </button>
            <Seg label="Wait before a retry" value={rules.policy} options={POLICIES} onChange={(policy) => act({ type: 'policy', policy })} />
            <Seg label="Retry budget" value={rules.budget ? 'on' : 'off'} options={BUDGET} onChange={(v) => act({ type: 'budget', on: v === 'on' })} />
          </>
        );
      }}
    >
      {({ now, narrow }) => <RetryLanes w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
