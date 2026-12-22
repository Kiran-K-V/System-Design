import { act, calm, leaders, nameOf, newCluster, QUORUM, run, SERVERS, type Action, type Cluster, type Server } from './raftSim.ts';

/** One guided moment: do something, run until `done`, then stop and explain. `start` is the cluster before `act`. */
export interface Beat {
  watch: (start: Cluster) => string;
  act?: (start: Cluster) => Action[];
  done: (c: Cluster, start: Cluster) => boolean;
  saw: (c: Cluster, start: Cluster) => string;
}

export interface Scene {
  id: string;
  label: string;
  setup: () => Cluster;
  beats: Beat[];
}

/** No scene beat may need more simulated time than this. scripts/test-raft-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 1500;

const quiet = (c: Cluster): Cluster => ({ ...c, notes: [] });
const settled = (seed: number) => quiet(run(newCluster(seed), BEAT_LIMIT_MS, (c) => calm(c) && c.messages.length === 0));
const withOneWrite = (seed: number) => {
  const c = settled(seed);
  return quiet(run(act(c, { type: 'write', id: leaders(c)[0].id }), c.t + BEAT_LIMIT_MS, (x) => calm(x) && x.messages.length === 0));
};

const candidates = (c: Cluster) => c.servers.filter((s) => s.up && s.role === 'candidate');
const lead = (c: Cluster) => leaders(c)[0];
const names = (list: Server[]) => list.map((s) => nameOf(s.id)).join(' and ');
const copies = (c: Cluster, value: string) => c.servers.filter((s) => s.log.some((e) => e.value === value)).length;
const lastValue = (s: Server) => s.log[s.log.length - 1].value;
const neighbour = (id: number) => (id + 1) % SERVERS;

/** Four live servers and two timers that end together, so the votes can divide two and two. */
function tiedTimers(): Cluster {
  const c = quiet(act(newCluster(SPLIT_SEED), { type: 'crash', id: 4 }));
  [150, 290, 150, 280, 300].forEach((ms, i) => (c.servers[i].timerAt = ms));
  return c;
}
const SPLIT_SEED = 2;

export const SCENES: Scene[] = [
  {
    id: 'elect',
    label: 'Elect a leader',
    setup: () => newCluster(4),
    beats: [
      {
        watch: () => 'Five servers and no leader. The ring around each server is its election timer. Each timer has a random length. Which server will ask for votes first?',
        done: (c) => candidates(c).length > 0,
        saw: (c) => `${names(candidates(c))} ran out of time first. It moved to term ${candidates(c)[0].term}, voted for itself, and sent a vote request (?) to every other server.`,
      },
      {
        watch: () => 'The requests travel. A server gives one vote per term, to the first candidate that asks and has an up-to-date log.',
        done: (c) => leaders(c).length > 0,
        saw: (c) => `${nameOf(lead(c).id)} has ${QUORUM} of ${SERVERS} votes. That is a majority, so it leads now. It does not wait for the other votes. No other server can also get ${QUORUM} votes in this term.`,
      },
      {
        watch: () => 'The leader sends heartbeats (small dots). Watch the timers of the other servers.',
        done: (c, s) => calm(c) && c.t > s.t + 140,
        saw: () => 'Each heartbeat refills the timer. While heartbeats arrive, no timer runs out and nobody starts an election.',
      },
    ],
  },
  {
    id: 'write',
    label: 'Commit a write',
    setup: () => settled(4),
    beats: [
      {
        watch: (s) => `A client writes A to the leader, ${nameOf(lead(s).id)}. The leader sends a copy to every server.`,
        act: (s) => [{ type: 'write', id: lead(s).id }],
        done: (c) => copies(c, 'A') >= QUORUM,
        saw: () => 'A is now on three servers, but its box is still dashed. The leader does not know about the copies until the answers come back. The client still waits.',
      },
      {
        watch: () => 'The answers (✓) travel back to the leader.',
        done: (c) => lead(c).commit === 1,
        saw: (c) => `${nameOf(lead(c).id)} counts ${QUORUM} copies, its own included. A is committed and the client gets an OK. The slower servers did not delay the client.`,
      },
      {
        watch: () => 'The followers do not know yet that A is committed. The next heartbeat tells them.',
        done: calm,
        saw: () => 'All five servers hold A, and all of them know it is committed.',
      },
    ],
  },
  {
    id: 'crash',
    label: 'Crash the leader',
    setup: () => withOneWrite(4),
    beats: [
      {
        watch: (s) => `${nameOf(lead(s).id)} leads, and A is committed. Now ${nameOf(lead(s).id)} crashes. Nobody announces it. How do the others find out?`,
        act: (s) => [{ type: 'crash', id: lead(s).id }],
        done: (c) => candidates(c).length > 0,
        saw: (c) => `The heartbeats stopped, so the timers ran down. ${names(candidates(c))} ran out first and asks for votes. Until a new leader wins, no write can commit.`,
      },
      {
        watch: () => 'Four servers are left. A candidate still needs three votes, because the majority is counted from all five.',
        done: (c) => leaders(c).length > 0,
        saw: (c) => `${nameOf(lead(c).id)} leads term ${lead(c).term}. It already has A. A server without A could not win, because voters that hold A refuse a candidate whose log is behind.`,
      },
      {
        watch: (s) => `${names(s.servers.filter((x) => !x.up))} restarts. It was the leader before the crash. Will it try to lead again?`,
        act: (s) => s.servers.filter((x) => !x.up).map((x) => ({ type: 'restart', id: x.id })),
        done: calm,
        saw: (c, s) => `No. A restarted server always starts as a follower. A heartbeat from ${nameOf(lead(c).id)} then gave ${names(s.servers.filter((x) => !x.up))} the new term.`,
      },
    ],
  },
  {
    id: 'cut',
    label: 'Cut the network',
    setup: () => withOneWrite(4),
    beats: [
      {
        watch: (s) => {
          const l = lead(s);
          return `The network breaks. ${nameOf(l.id)}, the leader, and ${nameOf(neighbour(l.id))} are on one side. Three servers are on the other side. Messages across the break are lost.`;
        },
        act: (s) => [lead(s).id, neighbour(lead(s).id)].map((id) => ({ type: 'cut', id })),
        done: (c) => leaders(c).length === 2,
        saw: (c) => {
          const [now, old] = leaders(c);
          return `Two servers now act as leader. ${nameOf(now.id)} won term ${now.term} with three votes. ${nameOf(old.id)} still leads term ${old.term}, because no message told it about the new term. Is this split brain?`;
        },
      },
      {
        watch: (s) => {
          const [now, old] = leaders(s);
          return `Two clients write at the same time. One writes to ${nameOf(old.id)}, the old leader. One writes to ${nameOf(now.id)}, the new leader.`;
        },
        act: (s) => [...leaders(s)].reverse().map((l) => ({ type: 'write', id: l.id })),
        done: (c) => {
          const [now, old] = leaders(c);
          return now.commit === now.log.length && copies(c, lastValue(old)) === 2;
        },
        saw: (c) => {
          const [now, old] = leaders(c);
          return `${lastValue(now)} is committed. ${lastValue(old)} has 2 copies of the 3 it needs, so ${nameOf(old.id)} can never commit it. That client gets no OK. Two leaders exist, but only one can commit. The data does not split.`;
        },
      },
      {
        watch: (s) => `The network heals. What happens to ${lastValue(leaders(s)[1])}, which was never committed?`,
        act: () => [{ type: 'heal' }],
        done: calm,
        saw: (c, s) => {
          const old = leaders(s)[1];
          return `${nameOf(old.id)} saw the higher term and stepped down. The log of ${nameOf(lead(c).id)} replaced ${lastValue(old)} with ${lastValue(lead(c))}. This is safe, because no client got an OK for ${lastValue(old)}. That client must retry.`;
        },
      },
    ],
  },
  {
    id: 'split',
    label: 'Split the vote',
    setup: tiedTimers,
    beats: [
      {
        watch: () => 'S5 is down. The timers of S1 and S3 are set to end at the same moment. Both will ask for votes.',
        done: (c) => candidates(c).length === 2 && candidates(c).every((s) => s.votes.length === 2),
        saw: () => 'Two votes each. All four live servers have voted in this term, so nobody can reach three. The election failed.',
      },
      {
        watch: () => 'Nothing is broken. Each candidate has a new random timer. Watch which one ends first.',
        done: (c) => leaders(c).length > 0,
        saw: (c) => `The new timers did not end together. ${nameOf(lead(c).id)} asked first in term ${lead(c).term} and won. Random timers make a second tie unlikely.`,
      },
    ],
  },
];

export const sandboxCluster = () => withOneWrite(4);

/** One plain sentence on whether the cluster can work right now. */
export function describe(c: Cluster): string {
  const canCommit = (s: Server) => c.servers.filter((x) => x.up && x.cutOff === s.cutOff).length >= QUORUM;
  const ls = leaders(c);
  const working = ls.find(canCommit);
  const stuck = ls.filter((l) => l !== working);
  if (working && stuck.length) return `${nameOf(working.id)} leads a majority and can commit. ${names(stuck)} still acts as leader, but cannot commit.`;
  if (working) return `${nameOf(working.id)} leads term ${working.term} and reaches a majority. Writes commit.`;
  const group = c.servers.find((s) => s.up && canCommit(s));
  if (group) return stuck.length ? `${names(stuck)} acts as leader without a majority. The other side can elect a new leader.` : 'No leader. A majority is connected, so an election can succeed.';
  return `No group has ${QUORUM} connected servers. Nothing can commit until more servers return.`;
}
