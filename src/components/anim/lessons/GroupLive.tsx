import SimPlayer, { simButton } from '../SimPlayer';
import GroupView from './GroupView';
import { act, NAMES, nextEventAt, run } from './groupSim.ts';
import { describe, freeWorld, SCENES } from './groupScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: freeWorld };

export default function GroupLive() {
  return (
    <SimPlayer
      title="Consumer group, live"
      model={MODEL}
      msPerSec={700}
      describe={describe}
      legend="Top: the coordinator, the broker that manages the group named billing, and three consumers with the partitions each one owns. Dots that travel up are heartbeats. Below: six partition logs. A letter is the key of a record. The pill shows the reader of that log, and the green bar is the group's bookmark (dashed when it is further left than the picture shows). Lag counts records nobody has read yet (Kafka's tools count from the bookmark). Records marked “again” were processed once and will run again. A record with a double border and a 2× badge was processed twice. Tinted logs belong to a crashed consumer until the group catches up on them.
        Example values: 5 records per second, 0.22 s of work per record, a commit every 2.5 s. The rebalance is cooperative. The session timeout here is 4.5 s, a tenth of Kafka's 45 s default, and heartbeats are sent every 0.3 s. Restart works after the group has removed the consumer. At 1x, the model runs at 0.7 times real speed, so the 4.5 s wait takes about 6 seconds on screen."
      controls={({ now, act }) => (
        <div className="flex flex-wrap gap-2">
          {now.consumers.map((c) => (
            <button key={c.id} type="button" className={simButton} disabled={!c.alive && c.member} onClick={() => act({ type: c.alive ? 'crash' : 'restart', id: c.id })}>
              {c.alive ? 'Crash' : 'Restart'} {NAMES[c.id]}
            </button>
          ))}
          <button type="button" className={simButton} disabled={now.t < now.burstUntil} onClick={() => act({ type: 'burst' })}>
            Send a traffic burst
          </button>
        </div>
      )}
    >
      {({ now, narrow }) => <GroupView w={now} narrow={narrow} />}
    </SimPlayer>
  );
}
