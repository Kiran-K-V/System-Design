import SimPlayer, { simButton } from '../SimPlayer';
import ExpertView from './ExpertView';
import { act, copyOn, nextEventAt, run } from './expertSim.ts';
import { describe, freeWorld, SCENES } from './expertScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };

export default function ExpertLive() {
  return (
    <SimPlayer
      title="Expert routing, live"
      model={MODEL}
      msPerSec={5}
      describe={describe}
      legend="Each GPU is drawn in two parts: its own tokens at the top, and its experts at the bottom. The shape of a token shows the GPU where it started. The letter is the expert it needs, and a tick marks a result. The bottom bars show the time of each step: out, longest line, back.
        The model has one layer and one expert per token. Real models often pick more. Values are examples: 10 ms for each exchange and 5 ms of work per token. Routing is not counted. At 1x, time runs 200 times slower than real time."
      controls={({ now, act }) => {
        const { hot } = now.want;
        const copied = copyOn(now.want) !== null;
        return (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={simButton} onClick={() => act({ type: 'traffic', hot: !hot })}>
              {hot ? 'Even traffic' : 'Make an expert hot'}
            </button>
            <button type="button" className={simButton} disabled={!hot && !copied} onClick={() => act({ type: copied ? 'remove' : 'copy' })}>
              {copied ? 'Remove the copy' : 'Copy the hot expert'}
            </button>
          </div>
        );
      }}
    >
      {({ now, narrow }) => <ExpertView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
