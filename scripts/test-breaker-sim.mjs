// Run: node scripts/test-breaker-sim.mjs
import assert from 'node:assert/strict';
import { act, busy, nextEventAt, RESET_MS, run, start, THREADS, THRESHOLD, TIMEOUT_MS, waiting } from '../src/components/anim/lessons/breakerSim.ts';
import { BEAT_LIMIT_MS, describe, openOnHang, SCENES, warm } from '../src/components/anim/lessons/breakerScenes.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const hang = (w) => act(w, { type: 'hang' });
const diff = (a, b, k) => b.totals[k] - a.totals[k];

const bounded = (w) => {
  assert.ok(w.requests.length <= THREADS, 'never more requests than threads');
  assert.ok(new Set(w.requests.map((r) => r.thread)).size === w.requests.length, 'one request per thread');
  assert.ok(w.marks.length < 30 && w.answers.length <= 16, 'no list grows without limit');
  return false;
};

let worstFill = 0;
let worstOpen = 0;
for (const seed of SEEDS) {
  // Healthy: threads to spare, nothing fails, the breaker stays closed.
  const calm = run(start(seed, true), 30_000, bounded);
  const { timeout, error, refused, ownNoThread, depNoThread } = calm.totals;
  assert.equal(timeout + error + refused + ownNoThread + depNoThread, 0, 'no failures while healthy');
  assert.equal(calm.breaker.state, 'closed');

  // No breaker: the pool fills, and requests that never call the dependency fail.
  const a = hang(warm(seed, false));
  const full = run(a, Infinity, (w) => busy(w) === THREADS);
  worstFill = Math.max(worstFill, full.t - a.t);
  const later = run(full, full.t + 20_000, bounded);
  const own = diff(full, later, 'ownNoThread');
  const ownAll = own + diff(full, later, 'ownOk');
  assert.ok(own / ownAll > 0.3, `many own requests fail without a breaker (${own} of ${ownAll})`);

  // With a breaker: it opens on exactly the threshold, and the caller recovers.
  const b = hang(warm(seed, true));
  const opened = run(b, Infinity, (w) => w.breaker.state === 'open');
  worstOpen = Math.max(worstOpen, opened.t - b.t);
  assert.equal(diff(b, opened, 'timeout'), THRESHOLD);
  const clear = openOnHang(seed);
  assert.equal(waiting(clear), 0);
  // While open: nothing reaches the dependency, and no own request fails.
  const held = run(clear, clear.breaker.since + RESET_MS - 1, (w) => (assert.equal(waiting(w), 0, 'no call leaves while open'), false));
  assert.ok(diff(clear, held, 'refused') > 0);
  assert.equal(diff(clear, held, 'ownNoThread'), 0);
  // Long hang: the breaker keeps the caller healthy through many probes, one call at a time.
  const long = run(held, held.t + 60_000, (w) => (assert.ok(waiting(w) <= 1, 'at most one probe at a time'), bounded(w)));
  assert.equal(diff(held, long, 'ownNoThread'), 0, 'the caller stays healthy while the dependency is hung');
  assert.ok(diff(held, long, 'probeFail') >= 7 && long.totals.probeOk === 0);
  // Heal: closed again within one wait, one probe and a little slack.
  const healed = act(long, { type: 'heal' });
  const closed = run(healed, Infinity, (w) => w.breaker.state === 'closed');
  assert.ok(closed.t - healed.t <= RESET_MS + TIMEOUT_MS + 500);
  assert.equal(closed.breaker.failures, 0);
  const after = run(closed, closed.t + 10_000, bounded);
  assert.ok(diff(closed, after, 'depOk') > 20 && after.breaker.state === 'closed');

  // A lone failure never trips it.
  const blipped = run(act(warm(seed, true), { type: 'blip' }), 10_000);
  assert.ok(blipped.totals.error === 1 && blipped.totals.opened === 0 && blipped.breaker.failures === 0);
}
console.log(`${SEEDS.length} seeds: pool full within ${worstFill} ms of the hang, breaker open within ${worstOpen} ms`);

// Turned on over a jammed pool, the breaker does not count calls made before it.
for (const seed of SEEDS) {
  let w = run(hang(warm(seed, false)), Infinity, (x) => busy(x) === THREADS && waiting(x) > 0);
  const early = waiting(w);
  w = act(w, { type: 'breaker', on: true });
  assert.match(describe(w), /only calls made since it was turned on/);
  // No call made after the switch can time out before this.
  const later = run(w, w.t + TIMEOUT_MS, (x) => (assert.equal(x.breaker.failures, 0), false));
  assert.equal(later.totals.timeout - w.totals.timeout, early, 'every earlier call timed out');
  assert.equal(later.breaker.failures, 0, 'earlier timeouts are not counted');
  assert.equal(later.breaker.state, 'closed');
}

// "Fail one call" and then "Hang": the hung dependency returns nothing, not even an error.
{
  const w = run(act(act(warm(7, true), { type: 'blip' }), { type: 'hang' }), 20_000);
  assert.equal(w.totals.error, 0, 'a hung dependency returns no error');
  assert.equal(w.blip, false);
}

// The five failures stay counted while the breaker is open, probes included, so the drawing keeps five crosses.
{
  let w = openOnHang(7);
  run(w, w.t + 20_000, (x) => (assert.equal(x.breaker.failures, THRESHOLD), false));
}

// Frame rate: one call equals many 1 ms steps, with actions in between.
{
  const script = [
    [1500, { type: 'blip' }],
    [3000, { type: 'hang' }],
    [12_000, { type: 'heal' }],
    [19_000, { type: 'breaker', on: false }],
    [20_000, { type: 'hang' }],
    [24_000, { type: 'breaker', on: true }],
    [30_000, null],
  ];
  let big = start(5, true);
  let small = start(5, true);
  for (const [at, a] of script) {
    big = run(big, at);
    while (small.t < at) small = run(small, small.t + 1);
    assert.deepEqual(small, big, `same state at ${at}`);
    if (a) [big, small] = [act(big, a), act(small, a)];
  }
  assert.ok(nextEventAt(big) > big.t - 1);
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

// What the captions claim, on the scene seed.
{
  const scene = SCENES[1];
  let w = scene.setup();
  for (const beat of scene.beats) {
    const begin = w;
    for (const a of beat.act?.(begin) ?? []) w = act(w, a);
    w = run(w, Infinity, (x) => beat.done(x, begin));
    if (beat === scene.beats[2]) assert.equal(w.totals.ownNoThread - begin.totals.ownNoThread, 0, 'open breaker: no square request fails');
  }
}

// The full-pool caption gives the total of square requests, and every one is accounted for.
for (const seed of SEEDS) {
  const scene = SCENES[0];
  let w = warm(seed, false);
  let begin = w;
  for (const beat of scene.beats) {
    begin = w;
    for (const a of beat.act?.(begin) ?? []) w = act(w, a);
    w = run(w, Infinity, (x) => beat.done(x, begin));
  }
  const failed = diff(begin, w, 'ownNoThread');
  const taken = diff(begin, w, 'ownTaken');
  assert.match(scene.beats[2].saw(w, begin), taken ? new RegExp(`^${failed} of ${failed + taken} square requests failed`) : new RegExp(`^All ${failed} square requests failed`));
  // "Just after one came free": each square request that got in found a pool that had just been full.
  let freedAt = -Infinity;
  let before = begin;
  // Count the square requests that got a thread from the requests themselves, not from the counter.
  const seen = new Set();
  run(begin, w.t, (x) => {
    for (const r of x.requests) if (r.kind === 'own' && r.start > begin.t) seen.add(r.id);
    if (busy(x) < busy(before)) freedAt = x.t;
    if (x.totals.ownTaken > before.totals.ownTaken) assert.ok(x.t - freedAt <= 600, `seed ${seed}: a thread was free for ${x.t - freedAt} ms`);
    before = x;
    return false;
  });
  assert.equal(taken, seen.size, `seed ${seed}: the total counts every square request that got a thread`);
}

console.log('\nfree play');
let w = warm(7, true);
for (const [a, ms] of [[null, 0], [{ type: 'blip' }, 900], [{ type: 'hang' }, 1000], [null, 2500], [{ type: 'heal' }, 100], [null, 3000], [null, 4000], [{ type: 'breaker', on: false }, 100], [{ type: 'hang' }, 500], [null, 3000]]) {
  if (a) w = act(w, a);
  w = run(w, w.t + ms);
  console.log('  -', describe(w));
}
