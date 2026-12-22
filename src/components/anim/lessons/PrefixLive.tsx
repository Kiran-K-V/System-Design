import SimPlayer, { simButton } from '../SimPlayer';
import PrefixView from './PrefixView';
import { act, chatOver, nextEventAt, QUEUE_MAX, run } from './prefixSim.ts';
import { describe, freeWorld, SCENES } from './prefixScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };

export default function PrefixLive() {
  return (
    <SimPlayer
      title="Prefix cache tree, live"
      model={MODEL}
      msPerSec={1000}
      describe={describe}
      legend="Top: the request, one cell per token, then an arrow and the answer. A cell with a bar cost GPU work. A filled cell without a bar was reused. Below: the tree of stored cells, which grows from the dot, the root. Oldest: the leaf that goes next when memory is full.
        Example values: memory for 22 tokens, one word per token, and answers of one token. A real engine holds far more. At 1x, one computed token takes 0.6 seconds. A real GPU reads many prompt tokens at once, and can read thousands in that time."
      controls={({ now, act }) => {
        const busy = now.queue.length >= QUEUE_MAX;
        return (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={simButton} disabled={busy} onClick={() => act({ type: 'ask' })}>
              Ask a new question
            </button>
            <button type="button" className={`${simButton} min-w-36`} disabled={busy} onClick={() => act({ type: 'turn' })}>
              {chatOver(now) ? 'Start a new chat' : 'Next chat turn'}
            </button>
            <button type="button" className={simButton} disabled={busy} onClick={() => act({ type: 'stamp', place: 'first' })}>
              Put the time first
            </button>
          </div>
        );
      }}
    >
      {({ now, narrow }) => <PrefixView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
