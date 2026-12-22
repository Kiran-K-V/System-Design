import SimPlayer, { simButton } from '../SimPlayer';
import FailoverView from './FailoverView';
import { act, nextEventAt, run } from './failoverSim.ts';
import { describe, freeWorld, SCENES } from './failoverScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };

export default function FailoverLive() {
  return (
    <SimPlayer
      title="Provider failover, live"
      model={MODEL}
      msPerSec={1000}
      describe={describe}
      legend="Each dot is one user call. A ring around it: it failed once and was sent again. A dashed ring: the probe. A cross: failed. A square with a cross: the user got only a “try later” answer. The wide band under a rail shows its share of new calls.
        Example values: 3 failures in a row open the switch, the pause is 4 s, and the ramp goes 10%, 50%, 100%. A real router often pauses much longer. The first four parts give each provider all the room it needs. “Cold backup” and free play add a limit on sudden rises (429). Its rule is also an example: an idle provider takes 3 calls in 1.5 s, and each next 1.5 s it takes up to twice as many as in the last. At 1x, one second in the model is one second on screen."
      controls={({ now, act }) => {
        const { main, backup } = now.providers;
        return (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={`${simButton} border-accent font-semibold`} onClick={() => act({ type: main.broken ? 'heal' : 'break', who: 'main' })}>
              {main.broken ? 'Heal the main provider' : 'Break the main provider'}
            </button>
            <button type="button" className={simButton} onClick={() => act({ type: backup.broken ? 'heal' : 'break', who: 'backup' })}>
              {backup.broken ? 'Heal the backup' : 'Break the backup'}
            </button>
          </div>
        );
      }}
    >
      {({ now, narrow }) => <FailoverView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
