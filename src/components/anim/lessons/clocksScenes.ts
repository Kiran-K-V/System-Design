import type { Beat, Scene } from '../sim.ts';
import { errorAt, gap, lastWrite, MAX_ERROR_MS, NAMES, reading, SYNC_MS, world, wrong, writing, type Action, type Server, type World } from './clocksSim.ts';

export const SEED = 5;
/** No scene beat may need more simulated time than this. scripts/test-clocks-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 8000;

/** Clock time of day for a reading in ms. The demo day starts at 12:00:00. */
export function clockText(ms: number): string {
  const tenths = Math.floor(ms / 100) + 12 * 36000;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(tenths / 36000))}:${two(Math.floor(tenths / 600) % 60)}:${two(Math.floor(tenths / 10) % 60)}.${tenths % 10}`;
}
export const secs = (ms: number) => `${(Math.abs(ms) / 1000).toFixed(1)} s`;

const last = (w: World, s: Server) => lastWrite(w, s)!;
const settled = (w: World, s: Server) => lastWrite(w, s)?.phase === 'done';
const write = (server: Server, after?: number): Action => ({ type: 'write', server, after });

type B = Beat<World, Action>;

const writeA: B = {
  watch: (s) => `Server A writes x = ${s.nextValue} and stamps it with its own clock. The database is empty, so it has nothing to compare with.`,
  act: () => [write(0)],
  done: (w) => settled(w, 0),
  saw: (w) => `The database holds x = ${last(w, 0).value} with the stamp ${clockText(last(w, 0).stamp)}. That stamp is all the database knows about the time of this write.`,
};

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'agree',
    label: 'Clocks agree',
    setup: () => world(SEED),
    beats: [
      writeA,
      {
        watch: (s) => `Now server B writes x = ${s.nextValue}, a little later. The database keeps whichever write has the larger stamp. This rule is called last write wins.`,
        act: () => [write(1)],
        done: (w) => settled(w, 1),
        saw: (w) => `B's stamp is larger, so x = ${last(w, 1).value} replaces x = ${last(w, 0).value}. The newer write won. That is right, but only because the two clocks show the same time.`,
      },
    ],
  },
  {
    id: 'drift',
    label: 'Clocks drift',
    setup: () => world(SEED, [0, 0], [0.6, -0.1]),
    beats: [
      {
        watch: () => 'Both clocks start at the same time. A clock is a small crystal, and no two run at exactly the same speed. Will these two stay together?',
        done: (w) => w.t >= 6000,
        saw: (w) => `A now runs ${secs(errorAt(w.clocks[0], w.t))} ahead and B ${secs(errorAt(w.clocks[1], w.t))} behind. Neither server can tell. Each one can only read its own clock. This slow sliding apart is called drift.`,
      },
      writeA,
      {
        watch: (s) => `B writes x = ${s.nextValue} now, after A's write. Predict: which value will the database keep?`,
        act: () => [write(1)],
        done: (w) => settled(w, 1),
        saw: (w) =>
          `The database kept x = ${w.store!.value}, because ${clockText(w.store!.stamp)} is larger than ${clockText(last(w, 1).stamp)}. The newer write x = ${last(w, 1).value} is gone. B's customer was still told "saved", and no error appeared anywhere.`,
      },
    ],
  },
  {
    id: 'sync',
    label: 'Sync the clocks',
    setup: () => world(SEED, [3000, -2000]),
    beats: [
      {
        watch: (s) => `The clocks are ${secs(gap(s))} apart. Each server now asks a time server for the right time. This protocol is called NTP.`,
        act: () => [{ type: 'sync' }],
        done: (w, s) => w.t >= s.t + SYNC_MS + 1500,
        saw: (w) => `The gap is now ${secs(gap(w))}. It is small, but not zero: the answer takes time to travel, so a server cannot know exactly how old it is. Note that A's clock jumped backward.`,
      },
      {
        watch: () => 'A writes, and B writes 0.2 seconds later. The clocks are now close. Is close enough?',
        act: () => [write(0), write(1, 200)],
        done: (w) => settled(w, 1),
        saw: (w) => `No. B wrote later, but its stamp ${clockText(last(w, 1).stamp)} is smaller than ${clockText(last(w, 0).stamp)}. If the server that is ahead writes first, a write from the other server inside the clock gap is lost. Sync makes this rarer. It does not stop it.`,
      },
    ],
  },
  {
    id: 'back',
    label: 'Time steps back',
    setup: () => world(SEED, [9000, 0]),
    beats: [
      {
        watch: (s) => `This time only server A matters. Its clock is ${secs(errorAt(s.clocks[0], s.t))} ahead. It writes x = ${s.nextValue}.`,
        act: () => [write(0)],
        done: (w) => settled(w, 0),
        saw: (w) => `The database holds x = ${last(w, 0).value} with the stamp ${clockText(last(w, 0).stamp)}. So far nothing is wrong.`,
      },
      {
        watch: () => "A sync arrives. A's clock is ahead, so what must the correction do to it?",
        act: () => [{ type: 'sync' }],
        done: (w, s) => w.t >= s.t + SYNC_MS + 1500,
        saw: (w) => `It moved A's clock back by ${secs(w.clocks[0].step!.by)}. A wall clock can show a time that it has already shown before.`,
      },
      {
        watch: (s) => `The same server A now writes x = ${s.nextValue}. No other server is involved.`,
        act: () => [write(0)],
        done: (w) => settled(w, 0),
        saw: (w) =>
          `A's new stamp ${clockText(last(w, 0).stamp)} is older than its last one, so x = ${last(w, 0).value} is dropped. To order events, count them. See below.`,
      },
    ],
  },
];

export const freeWorld = () => world(SEED, [0, 0], [0.1, -0.05]);

const either = (servers: Server[]) => (servers.length === 2 ? 'both servers' : `server ${NAMES[servers[0]]}`);

/** What is going on in free play, and what to try. */
export function describe(w: World): string {
  if (w.sync) return 'A time server is sending the right time to both servers.';
  const flying = ([0, 1] as const).filter((s) => writing(w, s));
  const going = flying.filter((s) => lastWrite(w, s)!.phase !== 'reply');
  if (going.length === 2) return 'Writes from both servers are on their way. The database will keep the larger stamp.';
  if (going.length) return `The write from ${either(going)} is on its way. The database will keep the larger stamp.`;
  if (flying.length) return `The database has decided. Its answer is going back to ${either(flying)}.`;
  if (wrong(w)) {
    const stamp = w.store!.stamp;
    const behind = ([0, 1] as const).filter((s) => reading(w, s) < stamp);
    const lost = `Wrong value: the database holds x = ${w.store!.value}, but x = ${w.newest!.value} was written later. No error appeared.`;
    if (!behind.length) return `${lost} Both clocks have passed that stamp, so the next write wins. x = ${w.newest!.value} stays lost. Write again and watch.`;
    const who = behind.length === 2 ? 'either server' : NAMES[behind[0]];
    return `${lost} A write from ${who} still loses until its clock passes ${clockText(stamp)}. Try it now.`;
  }
  const atLimit = errorAt(w.clocks[0], w.t) >= MAX_ERROR_MS;
  const state = `${w.store ? `The database holds the newest value, x = ${w.store.value}. ` : ''}The clocks are ${secs(gap(w))} apart.`;
  if (atLimit) return `${state} A is at the push limit. Sync both clocks, then write from each server.`;
  return `${state} To break it: push A ahead, write from A, then write from B soon after.`;
}
