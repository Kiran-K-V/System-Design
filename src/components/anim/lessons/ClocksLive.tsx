import SimPlayer, { simButton } from '../SimPlayer';
import ClocksView from './ClocksView';
import { act, errorAt, MAX_ERROR_MS, nextEventAt, PUSH_MS, run, writing } from './clocksSim.ts';
import { describe, freeWorld, SCENES } from './clocksScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };

export default function ClocksLive() {
  return (
    <SimPlayer
      title="Clocks lie, live"
      model={MODEL}
      msPerSec={1000}
      describe={describe}
      legend="Circle: server A and its writes. Square: server B. A card is one write with its value and its stamp. In the bottom panel, a filled mark is when a write happened and a hollow mark is what its stamp says.
        Clock errors here are seconds, so that you can see them. Real clocks drift by some millionths of a second each second, and after an internet time sync they are usually within milliseconds to tens of milliseconds. The model leaves out network delays that differ per write, lost messages and copies of the database. At 1x, true time runs at normal speed."
      controls={({ now, act }) => (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={simButton} disabled={writing(now, 0)} onClick={() => act({ type: 'write', server: 0 })}>
            Write from A
          </button>
          <button type="button" className={simButton} disabled={writing(now, 1)} onClick={() => act({ type: 'write', server: 1 })}>
            Write from B
          </button>
          <button type="button" className={simButton} disabled={errorAt(now.clocks[0], now.t) >= MAX_ERROR_MS} onClick={() => act({ type: 'push', server: 0 })}>
            {`Push A ahead ${PUSH_MS / 1000} s`}
          </button>
          <button type="button" className={simButton} disabled={now.sync !== null} onClick={() => act({ type: 'sync' })}>
            Sync both clocks
          </button>
        </div>
      )}
    >
      {({ now, narrow }) => <ClocksView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
