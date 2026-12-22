import SimPlayer, { simButton } from '../SimPlayer';
import RaftCluster from './RaftCluster';
import { act, leaders, nameOf, nextEventAt, run } from './raftSim.ts';
import { describe, sandboxCluster, SCENES } from './raftScenes.ts';

const MODEL = { sim: { run, act, nextEventAt }, scenes: SCENES, free: sandboxCluster };

export default function RaftLive() {
  return (
    <SimPlayer
      title="Raft, live"
      model={MODEL}
      msPerSec={32}
      describe={describe}
      legend="Ring: time left on the election timer. Moving marks: ? asks for a vote, a letter is a new entry, a small dot is a heartbeat or its answer, ✓ is yes, ✕ is no or lost. Boxes under a server are its log: solid is committed, dashed is not yet.
        Timers use the 150–300 ms range from the Raft paper. Heartbeats every 50 ms and message delays of 12–20 ms are example values. At 1x, time runs about 30 times slower than real time."
      controls={({ now, act }) => (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {leaders(now).map((l) => (
              <button key={l.id} type="button" className={simButton} onClick={() => act({ type: 'write', id: l.id })}>
                Write to {nameOf(l.id)}
              </button>
            ))}
            {leaders(now).length === 0 && <span className="flex h-11 items-center text-sm text-muted sm:h-9">No leader, so nobody accepts a write.</span>}
            {now.servers.some((x) => x.cutOff) && (
              <button type="button" className={simButton} onClick={() => act({ type: 'heal' })}>
                Heal the network
              </button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-5">
            {now.servers.map((x) => (
              <div key={x.id} role="group" aria-label={nameOf(x.id)} className="flex items-center gap-2 sm:flex-col sm:items-stretch">
                <span className="w-8 text-sm font-semibold sm:w-auto">{nameOf(x.id)}</span>
                <button type="button" className={`${simButton} flex-1 sm:flex-none`} onClick={() => act({ type: x.up ? 'crash' : 'restart', id: x.id })}>
                  {x.up ? 'Crash' : 'Restart'}
                </button>
                <button type="button" className={`${simButton} flex-1 sm:flex-none`} onClick={() => act({ type: x.cutOff ? 'rejoin' : 'cut', id: x.id })}>
                  {x.cutOff ? 'Rejoin' : 'Cut off'}
                </button>
              </div>
            ))}
          </div>
          <ol className="min-h-[7.5rem] space-y-1 text-sm" aria-label="Latest events">
            {[...now.notes].reverse().map((n) => (
              <li key={n.id} className="flex gap-2">
                <span aria-hidden="true" style={{ color: `var(--${n.tone})` }}>
                  ●
                </span>
                {n.text}
              </li>
            ))}
          </ol>
        </>
      )}
    >
      {({ now, narrow, act }) => <RaftCluster c={now} narrow={narrow} onServer={act && ((x) => act({ type: x.up ? 'crash' : 'restart', id: x.id }))} />}
    </SimPlayer>
  );
}
