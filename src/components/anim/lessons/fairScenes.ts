import type { Scene } from '../sim.ts';
import { COST, create, DEPTH_SEC, DEPTHS, IDS, NAMES, run, type Action, type TeamId, type World } from './fairSim.ts';

export const SEED = 23;
/** No scene beat may need more simulated time than this. scripts/test-fair-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 6000;

const [A, B, C] = IDS;
const sent = (w: World, s: World, i: TeamId) => w.teams[i].sent - s.teams[i].sent;
const refused = (w: World, s: World, i: TeamId) => w.teams[i].refused - s.teams[i].refused;
const borrowed = (w: World, s: World, i: TeamId) => w.teams[i].borrowed - s.teams[i].borrowed;
const lentBy = (w: World, s: World, i: TeamId) => w.teams[i].lent - s.teams[i].lent;
const after = (ms: number) => (w: World, s: World) => w.t >= s.t + ms;
const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
const surge = (team: TeamId): Action => ({ type: 'demand', team, demand: 'surge' });

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'shared',
    takeOver: false,
    label: 'One bucket',
    setup: () => run(create(SEED, 'shared', ['normal', 'normal', 'normal']), 600),
    beats: [
      {
        watch: () => `The tap drips tokens into one bucket for all three teams. A request takes ${COST} tokens from it. Now team B sends many times its share.`,
        act: () => [surge(B)],
        done: (w, s) => refused(w, s, B) >= 1,
        saw: () => `Team B drained the shared bucket faster than the tap fills it. Now a request gets through only when it finds ${COST} tokens in the bucket.`,
      },
      {
        watch: () => 'Teams A and C still send less than their share. Watch what happens to their requests.',
        done: (w, s) => refused(w, s, A) >= 2 && refused(w, s, C) >= 1,
        saw: (w, s) => `A was turned away ${n(refused(w, s, A), 'time')} and C ${n(refused(w, s, C), 'time')}, although both stay inside their share. B asks most often, so B gets most of the tokens.`,
      },
    ],
  },
  {
    id: 'each',
    takeOver: false,
    label: 'Three buckets',
    setup: () => create(SEED, 'each', ['quiet', 'normal', 'quiet']),
    beats: [
      {
        watch: () => `Now each team has its own bucket. The tap splits its drips 5 to 3 to 2, and each bucket holds ${DEPTH_SEC} seconds of drips. Team B surges again.`,
        act: () => [surge(B)],
        done: (w, s) => refused(w, s, B) >= 6,
        saw: (w, s) => `B emptied only its own bucket and was turned away ${n(refused(w, s, B), 'time')}. Teams A and C lost no request. The damage stays with B.`,
      },
      {
        watch: () => 'Teams A and C are quiet, so their buckets stay full. Watch where their next drips go.',
        done: (w, s) => w.thrown - s.thrown >= 20,
        saw: (w, s) => `A full bucket has no room, so ${w.thrown - s.thrown} tokens ran out and were thrown away. In the same time, B was turned away ${n(refused(w, s, B), 'time')}. B could have used those tokens.`,
      },
    ],
  },
  {
    id: 'lend',
    label: 'Lend overflow',
    setup: () => run(create(SEED, 'each', ['quiet', 'surge', 'quiet']), 2500),
    beats: [
      {
        watch: () => 'Same teams, one change. A channel now joins the overflow openings of the buckets. Watch what runs out of A and C.',
        act: () => [{ type: 'mode', mode: 'lend' }],
        done: (w, s) => borrowed(w, s, B) >= 20,
        saw: (w, s) => `B borrowed ${borrowed(w, s, B)} tokens: ${lentBy(w, s, A)} from A and ${lentBy(w, s, C)} from C. The lenders lost nothing, because their buckets had no room for these tokens.`,
      },
      {
        watch: () => 'Now team C surges too. Watch its bucket and its end of the channel.',
        act: () => [surge(C)],
        done: (w, s) => refused(w, s, C) >= 1,
        saw: () => 'C stopped lending as soon as its bucket was no longer full. It used its own tokens first. Now it is turned away, so it wants overflow too.',
      },
      {
        watch: () => 'Only A has overflow now, and both B and C want it. Watch how the channel splits it.',
        done: (w, s) => borrowed(w, s, B) >= 9 && borrowed(w, s, C) >= 6,
        saw: (w, s) => `In this part, B borrowed ${borrowed(w, s, B)} tokens and C borrowed ${borrowed(w, s, C)}. The overflow is split 3 to 2, like the shares of B and C.`,
      },
    ],
  },
  {
    id: 'back',
    takeOver: true,
    label: 'A returns',
    setup: () => run(create(SEED, 'lend', ['quiet', 'surge', 'quiet']), 4000),
    beats: [
      {
        watch: () => 'Team A was quiet and lent its overflow to B. Its bucket is still full. Now A comes back with a lot of work.',
        act: () => [surge(A)],
        done: (w, s) => sent(w, s, A) >= 5,
        saw: (w, s) => `A sent ${n(sent(w, s, A), 'request')} at once from its full bucket. The level fell below the opening, so A stopped lending. It did not have to ask for anything back.`,
      },
      {
        watch: () => 'Now A and B both want more than their shares. Watch where the drips of A go.',
        done: (w, s) => after(3000)(w, s) && refused(w, s, A) >= 1 && refused(w, s, B) >= 1,
        saw: (w, s) =>
          `A keeps all of its own drips and lent ${lentBy(w, s, A)} tokens. Both teams are now limited: A was turned away ${n(refused(w, s, A), 'time')} and B ${n(refused(w, s, B), 'time')}. Quotas do not create capacity. They decide who waits.`,
      },
    ],
  },
];

export const freeWorld = () => create(SEED, 'lend', ['quiet', 'surge', 'normal']);

const list = (ids: TeamId[]) => ids.map((i) => NAMES[i]).join(', ').replace(/, (?=\w$)/, ' and ');
const teams = (ids: TeamId[]) => `${ids.length > 1 ? 'teams' : 'team'} ${list(ids)}`;

/** One plain sentence on what happens in free play, and what to try next. */
export function describe(w: World): string {
  const turned = IDS.filter((i) => w.t - w.teams[i].refusedAt < 2000 && (w.mode === 'shared' || w.teams[i].demand === 'surge'));
  const hungry = IDS.filter((i) => w.teams[i].demand === 'surge');
  const calm = IDS.filter((i) => w.teams[i].demand !== 'surge');
  if (w.mode === 'shared') {
    const hurt = turned.filter((i) => calm.includes(i));
    if (hurt.length) return `One bucket: ${teams(hurt)} ${hurt.length > 1 ? 'are' : 'is'} turned away, although ${hurt.length > 1 ? 'they send less than their shares' : 'it sends less than its share'}. Give each team its own bucket.`;
    if (hungry.length) return `One bucket: ${teams(hungry)} ${hungry.length > 1 ? 'drain' : 'drains'} the tokens that all teams need. Watch the other teams.`;
    return 'One bucket, and no team sends too much. Set one team to surge.';
  }
  if (!hungry.length) return `No team wants more than its share, so full buckets overflow and the extra tokens are thrown away. Set a team to surge.`;
  if (!calm.length) return 'All three teams surge. No bucket stays full, so nothing overflows. Each team gets its own share. Set one team to quiet.';
  const full = calm.filter((i) => w.teams[i].water.level >= DEPTHS[i] - COST);
  if (!full.length) return `${teams(calm)[0].toUpperCase()}${teams(calm).slice(1)} must fill ${calm.length > 1 ? 'their buckets' : 'its bucket'} first. Only a full bucket overflows.`;
  if (w.mode === 'each')
    return `${turned.length ? `Only ${teams(turned)} ${turned.length > 1 ? 'are' : 'is'} turned away.` : 'Each team lives from its own bucket.'} The overflow of ${teams(full)} is thrown away. Lend the overflow.`;
  return `Each time the bucket of team ${full.map((i) => NAMES[i]).join(' or ')} is full, its overflow goes to ${teams(hungry)}. Set team ${NAMES[full[0]]} to surge, and it takes its capacity back at once.`;
}
