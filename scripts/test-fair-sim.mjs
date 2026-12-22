// Run: node scripts/test-fair-sim.mjs
import assert from 'node:assert/strict';
import { act, COST, create, GAP_MS, DEPTHS, IDS, inBuckets, nextEventAt, POOL_DEPTH, run } from '../src/components/anim/lessons/fairSim.ts';
import { BEAT_LIMIT_MS, describe, freeWorld, SCENES, SEED } from '../src/components/anim/lessons/fairScenes.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const DEMANDS = ['quiet', 'normal', 'surge'];

/** Invariants, checked after every single event. */
const check = (w) => {
  const lending = w.drops.length;
  assert.equal(w.banked + w.drips, inBuckets(w) + w.spent + w.thrown + lending, `tokens are conserved at ${w.t}`);
  IDS.forEach((i) => assert.ok(w.teams[i].water.level >= 0 && w.teams[i].water.level <= DEPTHS[i], 'bucket stays inside its depth'));
  assert.ok(w.pool.level >= 0 && w.pool.level <= POOL_DEPTH);
  assert.ok(w.spent <= w.banked + w.drips, 'never sends more than the limit plus the banked tokens');
  for (const m of w.teams) assert.ok(m.borrowed <= m.refusedTokens, 'a team never gets more than it asked for');
  assert.equal(w.teams.reduce((s, m) => s + m.lent, 0), w.lent);
  assert.ok(w.drops.length < 30 && w.requests.length < 30 && w.spills.length < 30, 'state is bounded');
  return false;
};

/** Each lent token must leave a bucket that is full at that moment. */
const lendCheck = () => {
  let before = null;
  return (w) => {
    check(w);
    if (before !== null && w.lent > before) {
      const d = w.drops.at(-1);
      assert.ok(d.lender !== null && d.lender !== d.team);
      assert.equal(w.teams[d.lender].water.level, DEPTHS[d.lender], 'lent only from a full bucket');
      assert.equal(w.mode, 'lend');
    }
    before = w.lent;
    return false;
  };
};

const rng = (seed) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

// A team inside its guarantee is never turned away in the per-team modes, whatever the others do, at its return too.
for (const seed of SEEDS) {
  const r = rng(seed);
  const good = seed % 3; // this team never surges
  const demands = IDS.map((i) => DEMANDS[Math.floor(r() * (i === good ? 2 : 3))]);
  let w = create(seed, r() < 0.5 ? 'each' : 'lend', demands);
  const watch = lendCheck();
  for (let k = 0; k < 40; k++) {
    w = run(w, w.t + 100 + Math.floor(r() * 2500), watch);
    const team = Math.floor(r() * 3);
    w = act(w, r() < 0.3 ? { type: 'mode', mode: r() < 0.5 ? 'each' : 'lend' } : { type: 'demand', team, demand: DEMANDS[Math.floor(r() * (team === good ? 2 : 3))] });
    check(w);
  }
  assert.equal(w.teams[good].refused, 0, `seed ${seed}: team ${good} stayed inside its share`);
}

// Any action order, the shared mode included.
for (const seed of SEEDS) {
  const r = rng(seed + 1000);
  let w = freeWorld();
  for (let k = 0; k < 30; k++) {
    w = run(w, w.t + Math.floor(r() * 1500), check);
    w = act(w, r() < 0.4 ? { type: 'mode', mode: ['shared', 'each', 'lend'][Math.floor(r() * 3)] } : { type: 'demand', team: Math.floor(r() * 3), demand: DEMANDS[Math.floor(r() * 3)] });
    check(w);
    assert.ok(describe(w).length > 20 && nextEventAt(w) > w.t);
  }
}

// A quiet team comes back to a full bucket: the whole burst goes through and its lending stops.
for (const seed of SEEDS) {
  let w = run(create(seed, 'lend', ['quiet', 'surge', 'quiet']), 6000);
  assert.ok(w.teams[0].water.level >= DEPTHS[0] - COST, 'the quiet bucket is nearly full');
  const full = Math.floor(w.teams[0].water.level / COST);
  const s = w;
  w = run(act(w, { type: 'demand', team: 0, demand: 'surge' }), s.t + 2000);
  assert.ok(w.teams[0].sent - s.teams[0].sent >= full, 'the burst is served');
  const lent = w.teams[0].lent;
  w = run(w, w.t + 20_000, check);
  assert.equal(w.teams[0].lent, lent, 'a hungry team lends nothing');
}

// Two borrowers split by their guarantees, 3 to 2. The small bucket of C is sometimes full for a moment, and then B gets the token.
for (const seed of SEEDS) {
  const s = run(create(seed, 'lend', ['quiet', 'surge', 'surge']), 8000);
  const w = run(s, s.t + 30_000, check);
  const ratio = (w.teams[1].borrowed - s.teams[1].borrowed) / (w.teams[2].borrowed - s.teams[2].borrowed);
  assert.ok(ratio > 1.35 && ratio < 1.85, `seed ${seed}: split ${ratio.toFixed(2)}`);
}

// Lending helps the surging team and costs the others nothing. In one shared bucket the quiet ones suffer.
for (const seed of SEEDS) {
  const go = (mode) => run(create(seed, mode, ['normal', 'surge', 'normal']), 30_000, check);
  const [shared, each, lend] = ['shared', 'each', 'lend'].map(go);
  assert.ok(shared.teams[0].refused > 0 && shared.teams[2].refused > 0, 'shared: inside the share and turned away');
  for (const w of [each, lend]) assert.equal(w.teams[0].refused + w.teams[2].refused, 0);
  assert.ok(lend.teams[1].sent > each.teams[1].sent && lend.thrown < each.thrown);
  assert.equal(each.lent, 0);
}

// When every team surges, each one gets exactly its share of the tap, and requests of one team keep their distance.
for (const seed of SEEDS) {
  const s = run(create(seed, 'lend', ['surge', 'surge', 'surge']), 10_000);
  const last = [-Infinity, -Infinity, -Infinity];
  let seen = s.nextId;
  const w = run(s, s.t + 30_000, (x) => {
    for (const r of x.requests.filter((q) => q.id >= seen)) {
      assert.ok(r.from - last[r.team] >= GAP_MS - 1, 'requests do not overlap');
      last[r.team] = r.from;
    }
    seen = x.nextId;
    return check(x);
  });
  assert.equal(w.lent, s.lent);
  [150, 90, 60].forEach((tokens, i) => assert.ok(Math.abs((w.teams[i].sent - s.teams[i].sent) * COST - tokens) <= COST + 1));
}

// Run split equals run whole, the input is not mutated, and ten minutes stay small.
{
  const start = freeWorld();
  const copy = structuredClone(start);
  const whole = run(start, 20_000);
  let split = start;
  for (let t = 13; t <= 20_000; t += 13) split = run(split, t);
  split = run(split, 20_000);
  assert.deepEqual(split, whole);
  act(start, { type: 'mode', mode: 'shared' });
  act(start, { type: 'demand', team: 2, demand: 'surge' });
  assert.deepEqual(start, copy, 'input is not mutated');
  let w = start;
  for (let t = 30_000; t <= 600_000; t += 30_000) {
    w = run(w, t, check);
    assert.ok(JSON.stringify(w).length < 6000, 'bounded');
  }
}

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = w;
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = act(w, a);
    const watch = lendCheck();
    w = run(w, start.t + BEAT_LIMIT_MS, (x) => (watch(x), beat.done(x, start)));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    if (scene.id !== 'shared') IDS.forEach((i) => w.teams[i].demand !== 'surge' && assert.equal(w.teams[i].refused, 0));
    console.log(`  < [${Math.round(w.t - start.t)} ms]`, beat.saw(w, start));
    if (scene.id === 'lend' && beat === scene.beats.at(-1)) assert.deepEqual([1, 2].map((i) => w.teams[i].borrowed - start.teams[i].borrowed), [9, 6]);
  }
}
console.log('\nfree play:', describe(run(freeWorld(), 5000)), `(seed ${SEED})`);
console.log('ok');
