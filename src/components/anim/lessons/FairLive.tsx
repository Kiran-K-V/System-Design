import SimPlayer from '../SimPlayer';
import { Seg } from './CacheWidgetFrame';
import { act, IDS, NAMES, nextEventAt, run, type Demand, type Mode } from './fairSim.ts';
import { describe, freeWorld, SCENES } from './fairScenes.ts';
import FairView from './FairView';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };
const DEMANDS: { id: Demand; label: string }[] = [
  { id: 'quiet', label: 'Quiet' },
  { id: 'normal', label: 'Normal' },
  { id: 'surge', label: 'Surge' },
];
const MODES: { id: Mode; label: string }[] = [
  { id: 'shared', label: 'One shared bucket' },
  { id: 'each', label: 'Bucket per team' },
  { id: 'lend', label: 'Lend the overflow' },
];

export default function FairLive() {
  return (
    <SimPlayer
      title="Fair share, live"
      model={MODEL}
      msPerSec={700}
      describe={describe}
      legend="The tap is the part of the provider limit that the gateway hands out. Each drop is one token. A small square is one request, and it takes 4 tokens. A square with a cross was turned away. A short mark on a bucket wall is one request worth of tokens. A quiet team sends 0.2 times its share, a normal team 0.8 times, and a surging team 4 times.
        These are example values: 10 tokens per second and buckets that hold 4 seconds of share. At 1x, time runs about 1.4 times slower than real time."
      controls={({ now, act }) => (
        <>
          <Seg label="Buckets" value={now.mode} options={MODES} onChange={(mode) => act({ type: 'mode', mode })} />
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {IDS.map((team) => (
              <div key={team} className="flex items-center gap-2">
                <span className="w-14 text-sm">Team {NAMES[team]}</span>
                <Seg label={`Team ${NAMES[team]} traffic`} value={now.teams[team].demand} options={DEMANDS} onChange={(demand) => act({ type: 'demand', team, demand })} />
              </div>
            ))}
          </div>
        </>
      )}
    >
      {({ now, narrow }) => <FairView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
