// Run: node scripts/test-retry-sim.mjs
import assert from 'node:assert/strict';
import { act, count, healthy, herd, HERD, inTime, run, steady } from '../src/components/anim/lessons/retrySim.ts';
import { BEAT_LIMIT_MS, SCENES } from '../src/components/anim/lessons/retryScenes.ts';
import { POLICIES } from '../src/components/anim/lessons/relRetry.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const CLIENT_SLOTS = 66;

const finish = (policy, seed) => {
  const [l] = run({ t: 0, lanes: [herd('', policy, seed)] }, 60_000, (w) => w.lanes[0].finishedAt !== null).lanes;
  assert.ok(l.finishedAt !== null && count(l, 'ok') + count(l, 'failed') === HERD);
  return l;
};
const plain = finish('expo', 1);
const wins = SEEDS.filter((s) => finish('full', s).finishedAt < plain.finishedAt).length;
const fewer = SEEDS.filter((s) => finish('full', s).totalCalls < plain.totalCalls).length;
console.log(`herd: no jitter ${plain.finishedAt} ms, ${plain.totalCalls} calls. Full jitter is faster in ${wins} and makes fewer calls in ${fewer} of ${SEEDS.length} runs`);
assert.ok(wins >= SEEDS.length * 0.95 && fewer >= SEEDS.length * 0.95, 'jitter wins for almost any seed');

const watchSlots = (w) => {
  for (const l of w.lanes) {
    for (const r of l.requests) assert.ok(r.slot < CLIENT_SLOTS, 'every request has a place in the drawing');
    for (const b of l.arrivals.slice(-2)) assert.ok(!b || b.fresh + b.retry <= 18, 'every bar fits the chart');
  }
  return false;
};
for (const { id } of POLICIES) {
  for (const budget of [false, true]) {
    const ok = SEEDS.slice(0, 12).filter((seed) => {
      let w = run({ t: 0, lanes: [steady('', id, budget, seed)] }, 1500, watchSlots);
      assert.ok(healthy(w.lanes[0], w.t), 'healthy before the freeze');
      w = run(act(w, { type: 'freeze' }), w.t + 15_000, watchSlots);
      return healthy(w.lanes[0], w.t);
    }).length;
    console.log(`storm: ${id}, budget ${budget}: recovers in ${ok} of 12`);
    assert.equal(ok, budget ? 12 : 0);
  }
}

{
  let w = run({ t: 0, lanes: [steady('', 'full', false, 1)] }, 1500);
  w = run(act(w, { type: 'freeze' }), w.t + 6000);
  assert.ok(inTime(w.lanes[0], w.t) < 7, 'the storm holds');
  w = run(act(w, { type: 'budget', on: true }), w.t + 8000);
  assert.ok(healthy(w.lanes[0], w.t), 'turning the budget on ends a running storm');
}

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = w;
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = act(w, a);
    w = run(w, start.t + BEAT_LIMIT_MS, (x) => beat.done(x, start));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    console.log(`  < [${Math.round(w.t - start.t)} ms]`, beat.saw(w, start));
  }
}
