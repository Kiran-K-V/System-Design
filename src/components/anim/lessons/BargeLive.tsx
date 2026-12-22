import SimPlayer, { simButton } from '../SimPlayer';
import BargeView from './BargeView';
import { act, DETECT_MS, nextEventAt, run, WINDOW_MS } from './bargeSim.ts';
import { describe, freeWorld, SCENES } from './bargeScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };

export default function BargeLive() {
  return (
    <SimPlayer
      title="Barge-in, live"
      model={MODEL}
      msPerSec={600}
      describe={describe}
      legend={`Sound flows from right to left past "now". Each box is one word of audio. A dashed box is written and not yet played. A word enters the history only after it has played to its end. The agent reacts after ${DETECT_MS} ms of sound. In that time a classifier checks for "mm-hm". A paused agent waits ${WINDOW_MS} ms for words. All values are examples. At 1x, time runs 1.7 times slower than real time.`}
      controls={({ act }) => (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={simButton} onClick={() => act({ type: 'interrupt' })}>
            Interrupt
          </button>
          <button type="button" className={simButton} onClick={() => act({ type: 'cough' })}>
            Cough
          </button>
          <button type="button" className={simButton} onClick={() => act({ type: 'mmhm' })}>
            Say mm-hm
          </button>
        </div>
      )}
    >
      {({ now, narrow }) => <BargeView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
