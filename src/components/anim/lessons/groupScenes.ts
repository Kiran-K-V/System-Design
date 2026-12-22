import type { Scene } from '../sim.ts';
import {
  act, lag, moving, NAMES, owned, PARTITIONS, PRODUCE_MS, run, stalled, TIMEOUT_MS, toReread, totalLag, uncommitted, WORK_MS, world,
  type Action, type Partition, type World,
} from './groupSim.ts';

export const SEED = 4;
/** No scene beat may need more simulated time than this. scripts/test-group-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 12_000;

const until = (w: World, done: (w: World) => boolean) => run(w, w.t + 30_000, done);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const join = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
const pNames = (parts: Partition[]) => join(parts.map((p) => `P${p.id}`));
const assignment = (w: World) => NAMES.map((n, id) => `${n} has ${pNames(owned(w, id))}`).join(', ');
const lagOf = (w: World, ids: number[]) => ids.reduce((n, id) => n + lag(w.parts[id]), 0);
const idsOf = (w: World, c: number) => owned(w, c).map((p) => p.id);

const C3 = 2;
/** Healthy group, a few seconds in, at a moment when C3 has finished work that it has not committed. */
const beforeCrash = () => until(run(world(SEED), 5000), (w) => uncommitted(w, C3) >= 3);
/** No partition is on its way, and every new owner has started. */
const settled = (w: World) => moving(w).length === 0 && w.parts.every((p) => p.readyAt <= w.t);
const caughtUp = (w: World) => moving(w).length === 0 && toReread(w) === 0 && w.parts.every((p) => lag(p) <= 1);
const afterCrash = () => {
  const gone = until(act(beforeCrash(), { type: 'crash', id: C3 }), (w) => !w.consumers[C3].member && caughtUp(w));
  return gone;
};

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'share',
    label: 'Share the work',
    setup: () => run(world(SEED), 700),
    beats: [
      {
        watch: () => 'Records arrive on the right. Each letter is a key, such as a user. The producer hashes the key to choose a partition. The group, called billing, splits the six partitions over three consumers. Which partition gets the next A?',
        done: (w, s) => w.t >= s.t + 5000,
        saw: (w) => `A always goes to P0, so one key stays in order. Each partition has exactly one reader in the group: ${assignment(w)}.`,
      },
      {
        watch: () => 'The pill above a record shows where its consumer reads. The green bar is the bookmark: the committed offset. A consumer moves it only now and then, not after every record.',
        done: (w, s) => w.t >= s.t + 3500 && NAMES.reduce((n, _, id) => n + uncommitted(w, id), 0) >= 4,
        saw: (w) => `${plural(NAMES.reduce((n, _, id) => n + uncommitted(w, id), 0), 'record')} (dashed) are finished but not yet committed. The group stores only the bookmark. If a consumer dies, the group goes back to it.`,
      },
    ],
  },
  {
    id: 'dies',
    label: 'A consumer dies',
    setup: beforeCrash,
    beats: [
      {
        watch: (s) => `C3 has finished ${plural(uncommitted(s, C3), 'record')} that it has not committed yet. Now its process crashes. It sends no goodbye. Watch ${pNames(owned(s, C3))} and the heartbeats.`,
        act: () => [{ type: 'crash', id: C3 }],
        done: (w) => w.t - w.consumers[C3].lastBeat >= 3000,
        saw: (w, s) => `The group only sees silence, so ${pNames(owned(w, C3))} still belong to C3 and nobody reads them. Their lag went from ${lagOf(s, idsOf(s, C3))} to ${lagOf(w, idsOf(s, C3))}. C1 and C2 read their own partitions as before.`,
      },
      {
        watch: () => `The coordinator waits for ${TIMEOUT_MS / 1000} seconds of silence. Then it must act. Where will C3's partitions go, and will the others stop?`,
        done: (w) => !w.consumers[C3].member && settled(w),
        saw: (w, s) => {
          const mine = owned(s, C3);
          const to = mine.map((p) => `P${p.id} to ${NAMES[w.parts[p.id].owner!]}`);
          return `The group removed C3 and gave ${join(to)}. Only the moved partitions stopped: a cooperative rebalance. Each new reader starts at the bookmark, not where C3 stopped.`;
        },
      },
      {
        watch: (s) => `${plural(toReread(s), 'record')} that C3 finished but never committed ${toReread(s) === 1 ? 'is' : 'are'} marked "again". Watch what the new readers do with ${toReread(s) === 1 ? 'it' : 'them'}.`,
        done: (w, s) => w.t >= s.t + 2200 && caughtUp(w),
        saw: (w, s) => `${plural(w.rereads, 'record')} ran twice (marked 2×). This is at-least-once delivery, so the work must be safe to repeat. Lag fell from ${totalLag(s)} to ${totalLag(w)}, because C1 and C2 had spare capacity. Two consumers now do the work of three, so a spike would hurt more.`,
      },
    ],
  },
  {
    id: 'back',
    label: 'It comes back',
    setup: afterCrash,
    beats: [
      {
        watch: () => 'C1 and C2 now read three partitions each. C3 restarts and joins the group. Which partitions will stop this time?',
        act: () => [{ type: 'restart', id: C3 }],
        done: (w, s) => w.t >= s.t + 2200 && settled(w),
        saw: (w) => `${pNames(owned(w, C3))} moved to C3. Each old owner was alive, so it committed first and then let go: no record ran twice this time. Bookmarks belong to the group, not to a consumer, so the new reader kept the place. The other ${w.parts.length - owned(w, C3).length} partitions never stopped.`,
      },
    ],
  },
];

export const freeWorld = () => run(world(SEED), 6000);

/** One or two plain sentences on how the free-play group is doing. */
export function describe(w: World): string {
  const up = w.consumers.filter((c) => c.alive);
  const silent = w.consumers.filter((c) => !c.alive && c.member);
  const total = totalLag(w);
  const names = (list: typeof up) => join(list.map((c) => NAMES[c.id]));
  if (!up.length) {
    const gone = w.consumers.filter((c) => !c.member);
    if (!gone.length) return `All consumers crashed, but the group has not noticed yet. Restart works after the timeout. Records pile up, and lag is ${total}.`;
    return `No consumer is running. Records pile up, and lag is ${total}. Restart ${names(gone)}.`;
  }
  if (silent.length) {
    const many = silent.length > 1;
    return `${names(silent)} ${many ? 'are' : 'is'} silent, but still counted as ${many ? 'members. Their' : 'a member. Its'} partitions wait until the timeout.`;
  }
  const moved = moving(w);
  if (moved.length === PARTITIONS) return 'Rebalancing: all partitions are changing owner, so nothing is read for a moment.';
  if (moved.length) return `Rebalancing: ${pNames(moved)} ${moved.length > 1 ? 'are' : 'is'} changing owner. The other partitions keep going.`;
  if (w.t < w.burstUntil) return `A traffic burst: records arrive faster than before. Lag is ${total}.`;
  if (w.parts.some((p) => stalled(w, p))) return `Some partitions have no reader. Lag is ${total}.`;
  if (up.length === 1) return `One consumer cannot keep up: it handles ${(1000 / WORK_MS).toFixed(1)} records per second, and ${1000 / PRODUCE_MS} arrive. Lag is ${total}. Restart another.`;
  if (w.parts.some((p) => lag(p) > 3)) return `${up.length} consumers are working through a backlog: lag is ${total}. Watch it drain.`;
  return `${up.length} consumers keeping up, lag ${total}. Crash one, or send a burst.`;
}
