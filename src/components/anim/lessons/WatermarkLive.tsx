import SimPlayer, { simButton } from '../SimPlayer';
import { Seg } from './CacheWidgetFrame';
import WatermarkLiveView from './WatermarkLiveView';
import { LONG_WAIT, nextEventAt, run, SHORT_WAIT } from './watermarkSim.ts';
import { describe, freeWorld, sceneAct, SCENES } from './watermarkScenes.ts';

const MODEL = { sim: { run, act: sceneAct, nextEventAt }, scenes: SCENES, free: freeWorld };
const WAITS = [
  { id: SHORT_WAIT, label: 'Wait 3 s' },
  { id: LONG_WAIT, label: 'Wait 15 s' },
];
const FLOW = [
  { id: 'flow', label: 'B flows' },
  { id: 'stuck', label: 'B is stuck' },
];
const IDLE = [
  { id: 'off', label: 'No idle detection' },
  { id: 'on', label: 'Idle after 8 s' },
];

export default function WatermarkLive() {
  return (
    <SimPlayer
      title="Watermarks, live"
      model={MODEL}
      msPerSec={2000}
      describe={describe}
      legend="Each square is an event. The number is the second it happened (its stamp). It flies to the 10 second window where the job puts it. Solid green window: closed, result sent. Red dotted window marked wrong: closed with events missing or extra. A crossed square was dropped. +N: more squares than fit. A new wait restarts the job. Underlined number in the bottom row: arrived after a newer stamp. The watermark label shows newest stamp minus wait. Flink's own value is 1 ms lower, so a watermark at 10 s closes the window from 0 to 10 s.
        Left out: Flink sends watermarks on a timer (200 ms by default), allowed lateness (0 here), and side outputs that can catch dropped events. The waits and delays are example values. At 1x, time runs 2 times faster than real time."
      controls={({ now, act }) => (
        <>
          <button type="button" className={simButton} disabled={now.flights.filter((f) => f.old).length >= 3} onClick={() => act({ type: 'old' })}>
            Send an event that is 14 s old
          </button>
          <Seg label="How long the watermark waits" value={now.wait} options={WAITS} onChange={(ms) => act({ type: 'wait', ms })} />
          <Seg label="Source B" value={now.sources[1].held ? 'stuck' : 'flow'} options={FLOW} onChange={(v) => act({ type: 'hold', src: 1, on: v === 'stuck' })} />
          <Seg label="Idle detection" value={now.idleness ? 'on' : 'off'} options={IDLE} onChange={(v) => act({ type: 'idleness', on: v === 'on' })} />
        </>
      )}
    >
      {({ now, narrow }) => <WatermarkLiveView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
