// Run: node scripts/test-shed-sim.mjs
import assert from 'node:assert/strict';
import { act, inTime, lane, LOW_LIMIT, QUEUE_LIMIT, queued, run, WINDOW_MS } from '../src/components/anim/lessons/shedSim.ts';
import { BEAT_LIMIT_MS, caughtUp, describe, fallen, SCENES, warm } from '../src/components/anim/lessons/shedScenes.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const bounded = (w) => {
  for (const l of w.lanes) {
    assert.ok(queued(l).length <= QUEUE_LIMIT, 'every queued call has a place in the drawing');
    assert.ok(l.calls.length <= QUEUE_LIMIT + 10 && l.recent.length < 80 && l.marks.length < 20, 'no list grows without limit');
  }
  return false;
};

const rates = { plainHigh: [], shedHigh: [], shedLow: [] };
for (const seed of SEEDS) {
  const calm = warm({ t: 0, lanes: [lane(seed, false), lane(seed, true)] });
  const later = run(calm, 40_000, bounded);
  for (const l of later.lanes) assert.equal(l.totals.high.timeout + l.totals.low.timeout + l.totals.high.refused, 0, 'normal load: nothing is lost');

  const from = act(calm, { type: 'overload', on: true });
  const a = run(from, from.t + 4000, bounded);
  const b = run(a, a.t + 30_000, bounded);
  const [plain, shed] = b.lanes.map((l, i) => {
    const d = (p, k) => l.totals[p][k] - a.lanes[i].totals[p][k];
    const share = (p) => d(p, 'ok') / (d(p, 'ok') + d(p, 'timeout') + d(p, 'refused'));
    return { high: share('high'), low: share('low') };
  });
  rates.plainHigh.push(plain.high);
  rates.shedHigh.push(shed.high);
  rates.shedLow.push(shed.low);
  // A score counts a call when it ends, so it moves as soon as the lane changes. Both lanes get the same calls.
  assert.equal(b.lanes[0].nextId, b.lanes[1].nextId);

  // After the spike, the shedding server recovers first.
  const end = act(a, { type: 'overload', on: false });
  const shedBack = run(end, Infinity, (w) => caughtUp(w.lanes[1])).t;
  const plainBack = run(end, Infinity, (w) => caughtUp(w.lanes[0])).t;
  assert.ok(shedBack < plainBack, 'shedding recovers first');
}
const max = (x) => Math.max(...x).toFixed(2);
const min = (x) => Math.min(...x).toFixed(2);
console.log(`${SEEDS.length} seeds, long overload, share answered in time: high without shedding at most ${max(rates.plainHigh)}, high with shedding at least ${min(rates.shedHigh)}, low with shedding ${min(rates.shedLow)} to ${max(rates.shedLow)} (limit ${LOW_LIMIT})`);
assert.ok(Math.max(...rates.plainHigh) < 0.05, 'without shedding almost nothing is in time');
assert.ok(Math.min(...rates.shedHigh) > 0.95, 'with shedding high priority gets through');
assert.ok(Math.max(...rates.shedLow) < 0.5 && Math.min(...rates.shedLow) > 0, 'low priority mostly loses, not always');

// The score counts settled calls of the last window only: answered, given up on or refused.
{
  const l = lane(1, false);
  l.recent = [
    { t: 1000, high: true, outcome: 'ok' },
    { t: 5000 - WINDOW_MS, high: true, outcome: 'ok' },
    { t: 4000, high: true, outcome: 'timeout' },
    { t: 4500, high: true, outcome: 'refused' },
    { t: 5000, high: true, outcome: 'ok' },
  ];
  assert.deepEqual(inTime(l, 5000, true), { ok: 1, all: 3 }, 'the score counts what ended in the last window');
  // A call enters the score at the moment it ends, not later.
  let w = act(warm({ t: 0, lanes: [lane(1, false)] }), { type: 'overload', on: true });
  w = run(w, w.t + 8000, (x) => {
    const now = x.lanes[0];
    const ended = ['high', 'low'].flatMap((p) => Object.values(now.totals[p])).reduce((a, b) => a + b, 0);
    assert.ok(ended === 0 || now.recent.at(-1).t <= x.t);
    return false;
  });
  for (const r of w.lanes[0].recent) assert.ok(r.t <= w.t && r.t > w.t - WINDOW_MS - 1000);
}

// The reveal. At no point where a guided scene stops do the scores favor the lane without shedding.
for (const scene of SCENES) {
  let w = scene.setup();
  const share = (l, high) => {
    const { ok, all } = inTime(l, w.t, high);
    return all ? ok / all : 1;
  };
  const stop = (where) => {
    if (w.lanes.length < 2) return;
    const [plain, shed] = w.lanes;
    assert.ok(share(shed, true) >= share(plain, true), `${scene.id} ${where}: high priority looks worse with shedding`);
    // Low priority may look worse with shedding only if the high score already shows why.
    if (share(shed, false) < share(plain, false)) assert.ok(share(shed, true) - share(plain, true) >= 0.5, `${scene.id} ${where}: low looks worse and nothing explains it`);
  };
  stop('setup');
  for (const [i, beat] of scene.beats.entries()) {
    const begin = w;
    for (const a of beat.act?.(begin) ?? []) w = act(w, a);
    w = run(w, Infinity, (x) => beat.done(x, begin));
    stop(`beat ${i}`);
    if (scene.id === 'shed') {
      assert.ok(fallen(w.lanes[0], w.t), `beat ${i}: the high score above has clearly fallen`);
      assert.equal(share(w.lanes[1], true), 1, `beat ${i}: high priority below is all in time`);
    }
    if (scene.id === 'all') assert.ok(fallen(w.lanes[0], w.t) || i > 0, 'the first beat ends on a low high-priority score');
    if (scene.id === 'all' && i === 1) assert.ok(w.lanes[0].totals.high.refused > 0, 'a full queue refuses high priority too');
  }
}
// Free play continues only from a scene with one lane, because the controls read one lane.
for (const scene of SCENES) assert.ok(scene.takeOver === false || scene.setup().lanes.length === 1, `${scene.id}: take over needs one lane`);

// Turning shedding on rescues a server that is already in trouble.
{
  let w = act(warm({ t: 0, lanes: [lane(1, false)] }), { type: 'overload', on: true });
  w = run(w, w.t + 8000);
  w = run(act(w, { type: 'shed', on: true }), w.t + 20_000);
  const high = inTime(w.lanes[0], w.t, true);
  assert.ok(high.all > 0 && high.ok === high.all, 'high priority recovers');
}

// Frame rate: one call equals many 1 ms steps, with actions in between.
{
  let big = { t: 0, lanes: [lane(5, false), lane(5, true)] };
  let small = structuredClone(big);
  for (const [at, a] of [[2000, { type: 'overload', on: true }], [8000, { type: 'shed', on: true }], [11_000, { type: 'overload', on: false }], [20_000, null]]) {
    big = run(big, at);
    while (small.t < at) small = run(small, small.t + 1);
    assert.deepEqual(small, big, `same state at ${at}`);
    if (a) [big, small] = [act(big, a), act(small, a)];
  }
  console.log('frame rate: 1 ms steps and single calls give the same state');
}

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const begin = w;
    console.log('  >', beat.watch(begin));
    for (const a of beat.act?.(begin) ?? []) w = act(w, a);
    w = run(w, begin.t + BEAT_LIMIT_MS, (x) => beat.done(x, begin));
    assert.ok(beat.done(w, begin), `${scene.id}: beat did not finish`);
    console.log(`  < [${Math.round(w.t - begin.t)} ms]`, beat.saw(w, begin));
    for (const text of [beat.watch(begin), beat.saw(w, begin)]) assert.ok(text.length <= 330, `caption too long: ${text.length}`);
  }
}

console.log('\nfree play');
let w = warm({ t: 0, lanes: [lane(4, true)] });
for (const [a, ms] of [[null, 0], [{ type: 'overload', on: true }, 5000], [{ type: 'shed', on: false }, 1000], [null, 5000], [{ type: 'shed', on: true }, 500], [{ type: 'overload', on: false }, 100], [null, 10_000]]) {
  if (a) w = act(w, a);
  w = run(w, w.t + ms);
  console.log('  -', describe(w));
}
