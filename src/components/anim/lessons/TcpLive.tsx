import SimPlayer, { simButton } from '../SimPlayer';
import { Seg } from './CacheWidgetFrame';
import TcpPath from './TcpPath';
import { describe, SCENES } from './tcpScenes.ts';
import { act, nextEventAt, run, tcp } from './tcpSim.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: tcp };
const TRAFFIC = [
  { id: 'off', label: 'Link is ours' },
  { id: 'on', label: 'Other traffic takes half' },
];

export default function TcpLive() {
  return (
    <SimPlayer
      title="Congestion control, live"
      model={MODEL}
      msPerSec={25}
      describe={describe}
      legend="Filled dot: a segment. Square: a segment sent again. Hollow dot: an ACK. Cross: a dropped segment. The dashed line in the chart is what the wires and the queue can hold together. Only you can see it.
        This is a small model with example values: a round trip takes 100 ms, the queue has 9 places, and each ACK names the segment that arrived. The window halves after a loss, as in classic TCP. Newer versions cut and grow by other rules. At 1x, time runs 40 times slower than real time."
      controls={({ now, act }) => (
        <>
          <button type="button" className={simButton} disabled={now.loseNext} onClick={() => act({ type: 'lose' })}>
            Lose one segment
          </button>
          <Seg label="Other traffic" value={now.otherTraffic ? 'on' : 'off'} options={TRAFFIC} onChange={(v) => act({ type: 'traffic', on: v === 'on' })} />
        </>
      )}
    >
      {({ now, narrow }) => <TcpPath w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
