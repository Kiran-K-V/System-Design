import SimPlayer from '../SimPlayer';
import { Seg } from './CacheWidgetFrame';
import ShedView from './ShedView';
import { act, nextEventAt, run } from './shedSim.ts';
import { describe, freeWorld, SCENES } from './shedScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };
const LOAD = [
  { id: 'normal', label: 'Normal load' },
  { id: 'over', label: 'Overload' },
];
const SHED = [
  { id: 'on', label: 'Shedding on' },
  { id: 'off', label: 'Shedding off' },
];

export default function ShedLive() {
  return (
    <SimPlayer
      title="Load shedding, live"
      model={MODEL}
      msPerSec={600}
      describe={describe}
      legend="Diamond: a high-priority call. Circle: a low-priority call. A hollow shape in the queue is a call whose caller already gave up. A cross is a refusal. The scores count the calls that ended in the last 2 s: answered in time, given up on, or refused.
        Example values: one worker, 0.25 s per call, a caller waits 2 s, the queue holds 32 calls, and low priority is refused when 3 calls wait. Left out: the small cost of a refusal, and retries. At 1x, time runs a little over half as fast as real time."
      controls={({ now, act }) => (
        <div className="flex flex-wrap items-center gap-2">
          <Seg label="Load" value={now.lanes[0].overload ? 'over' : 'normal'} options={LOAD} onChange={(v) => act({ type: 'overload', on: v === 'over' })} />
          <Seg label="Load shedding" value={now.lanes[0].shed ? 'on' : 'off'} options={SHED} onChange={(v) => act({ type: 'shed', on: v === 'on' })} />
        </div>
      )}
    >
      {({ now, narrow }) => <ShedView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
