import SimPlayer, { simButton } from '../SimPlayer';
import BreakerView from './BreakerView';
import { act, nextEventAt, run } from './breakerSim.ts';
import { describe, freeWorld, SCENES } from './breakerScenes.ts';
import { Seg } from './CacheWidgetFrame';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };
const BREAKER = [
  { id: 'on', label: 'Breaker on' },
  { id: 'off', label: 'No breaker' },
];

export default function BreakerLive() {
  return (
    <SimPlayer
      title="Circuit breaker, live"
      model={MODEL}
      msPerSec={600}
      describe={describe}
      legend="Round: a request that calls the dependency. Square: a request that needs only the caller. A box in the caller is one thread, and its bar fills toward the 3 s timeout. A shape with a cross failed. The small map shows the breaker's three states, and the lit one is the present state. A dashed ring marks the probe. After the 5 s wait the breaker is half-open, and nothing more happens until a call arrives. That call is the probe.
        Example values: 8 threads, 3 s timeout, 5 failures in a row to open, 5 s open before the probe. Left out: a queue for requests that find no free thread, and retries. At 1x, time runs a little over half as fast as real time."
      controls={({ now, act }) => (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={simButton} onClick={() => act({ type: now.hung ? 'heal' : 'hang' })}>
            {now.hung ? 'Heal the dependency' : 'Hang the dependency'}
          </button>
          <button type="button" className={simButton} disabled={now.hung || now.blip || (now.breaker.on && now.breaker.state !== 'closed')} onClick={() => act({ type: 'blip' })}>
            Fail one call
          </button>
          <Seg label="Circuit breaker" value={now.breaker.on ? 'on' : 'off'} options={BREAKER} onChange={(v) => act({ type: 'breaker', on: v === 'on' })} />
        </div>
      )}
    >
      {({ now, narrow }) => <BreakerView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
