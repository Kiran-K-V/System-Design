// Run: node scripts/test-clocks-sim.mjs
import assert from 'node:assert/strict';
import { act, errorAt, gap, jump, lastWrite, MAX_ERROR_MS, misordered, nextEventAt, PUSH_MS, reading, run, truthPair, world, wrong, writing } from '../src/components/anim/lessons/clocksSim.ts';
import { BEAT_LIMIT_MS, clockText, describe, freeWorld, SCENES } from '../src/components/anim/lessons/clocksScenes.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const W = (server, after) => ({ type: 'write', server, after });
const go = (w, ms) => run(w, w.t + ms);
/** A writes, then B writes `apart` ms later. */
const pair = (w, apart) => go(act(act(w, W(0)), W(1, apart)), apart + 5000);

assert.equal(clockText(0), '12:00:00.0');
assert.equal(clockText(-2000), '11:59:58.0');
assert.equal(clockText(61_250), '12:01:01.2');

// Clocks that agree: the later write always wins, however close the two are.
for (const apart of [1, 10, 100, 250, 1000, 4000]) {
  const w = pair(world(1), apart);
  assert.equal(w.store.value, 2, `agree, ${apart} ms apart`);
  assert.ok(!wrong(w));
}

// A ahead by E: B's later write is lost when it comes well inside E, and wins when it comes after E.
for (const ahead of [500, 2000, 6000]) {
  for (const apart of [1, 100, ahead - 100]) {
    const w = pair(world(1, [ahead, 0]), apart);
    assert.ok(w.store.value === 1 && wrong(w), `A ${ahead} ms ahead, B ${apart} ms later is lost`);
    assert.equal(lastWrite(w, 1).kept, false);
    assert.equal(lastWrite(w, 1).phase, 'done', 'the lost write is still answered');
  }
  assert.ok(!wrong(pair(world(1, [ahead, 0]), ahead + 100)));
}

// Sync: each error gets a sign from the seed. Only a write from the server that is ahead, followed inside the gap, can flip.
const gaps = [];
const orders = new Set();
for (const seed of SEEDS) {
  const w = go(act(world(seed, [3000, -2000]), { type: 'sync' }), 1500);
  const [a, b] = w.clocks.map((c) => errorAt(c, w.t));
  gaps.push(gap(w));
  orders.add(`${Math.sign(a)} ${Math.sign(b)}`);
  if (a > 0 === b > 0) assert.ok(gap(w) <= 100, `same signs, gap ${gap(w)}`);
  else assert.ok(gap(w) >= 300 && gap(w) <= 500, `opposite signs, gap ${gap(w)}`);
  assert.ok(w.clocks[0].step.by < 0 && w.clocks[1].step.by > 0);
  assert.equal(wrong(pair(w, 200)), a > 0 && b < 0, `seed ${seed}: A then B`);
  assert.equal(wrong(go(act(act(w, W(1)), W(0, 200)), 5200)), b > 0 && a < 0, `seed ${seed}: B then A`);
  assert.ok(!wrong(pair(w, 1000)), `seed ${seed}: writes 1 s apart do not flip`);
}
assert.equal(orders.size, 4, 'all four sign pairs occur');
console.log(`gap after sync over ${SEEDS.length} seeds: ${Math.min(...gaps)} to ${Math.max(...gaps)} ms`);

// A push adds exactly PUSH_MS to A's error.
{
  const w = go(freeWorld(), 3000);
  const p = act(w, { type: 'push', server: 0 });
  assert.equal(errorAt(p.clocks[0], p.t) - errorAt(w.clocks[0], w.t), PUSH_MS);
}

// The free-play hint works for a reader who waits for A's write to be decided, or a bit longer.
assert.match(describe(freeWorld()), /push A ahead, write from A, then write from B soon after/);
for (const wait of [200, 2600, 3500]) {
  let w = go(act(act(freeWorld(), { type: 'push', server: 0 }), W(0)), wait);
  w = go(act(w, W(1)), 4000);
  assert.ok(wrong(w), `B ${wait} ms after A is lost`);
}

// A server is busy until the answer is back.
{
  const w = go(act(freeWorld(), W(0)), 3000);
  assert.equal(lastWrite(w, 0).phase, 'reply');
  assert.ok(writing(w, 0) && !writing(w, 1));
  assert.match(describe(w), /^The database has decided\. Its answer is going back to server A/);
  assert.ok(!writing(go(w, 1000), 0));
}

// The true-time pair always holds the stored write, even after the kept writes forget it.
{
  let w = go(act(world(1, [MAX_ERROR_MS, -MAX_ERROR_MS]), W(0)), 3600);
  for (let i = 0; i < 5; i++) {
    w = go(act(w, W(1)), 3600);
    assert.deepEqual(truthPair(w).map((x) => x.value), [1, w.nextValue - 1]);
    assert.ok(misordered(truthPair(w)));
  }
  assert.ok(!w.writes.some((x) => x.value === 1), 'the stored write is older than the kept writes');
  // When the newest write is the stored one, the one before it is shown.
  const ok = pair(world(1), 1000);
  assert.deepEqual(truthPair(ok).map((x) => x.value), [1, 2]);
  assert.ok(!misordered(truthPair(ok)));
  // No order verdict before both writes are decided.
  const early = go(act(act(world(1, [2000, 0]), W(0)), W(1, 100)), 2650);
  assert.ok(truthPair(early)[0].kept && truthPair(early)[1].kept === null);
  assert.ok(!misordered(truthPair(early)));
  assert.ok(misordered(truthPair(go(early, 100))));
}

// Small corrections are not shown as jumps.
{
  const w = go(act(world(SEEDS[4], [9000, 0]), { type: 'sync' }), 1500);
  assert.ok(jump(w, 0) < -8000 && w.clocks[1].step.by !== 0);
  assert.equal(jump(w, 1), 0);
}

// One machine: after a step back its own later write carries a smaller stamp and is dropped.
for (const seed of SEEDS) {
  let w = go(act(world(seed, [9000, 0]), W(0)), 4000);
  const first = lastWrite(w, 0).stamp;
  w = go(act(w, { type: 'sync' }), 2000);
  w = go(act(w, W(0)), 4000);
  assert.ok(lastWrite(w, 0).stamp < first && w.store.value === 1 && wrong(w));
}

// describe names the wrong value, and says whether a new write can still lose.
{
  let w = pair(world(1, [9000, 0]), 100);
  assert.match(describe(w), /^Wrong value: the database holds x = 1, but x = 2 was written later/);
  assert.match(describe(w), /A write from B still loses until its clock passes 12:00:09\.0/);
  w = go(w, 8000);
  assert.ok(reading(w, 1) > w.store.stamp);
  assert.match(describe(w), /Both clocks have passed that stamp, so the next write wins\. x = 2 stays lost\./);
  assert.ok(!wrong(go(act(w, W(1)), 4000)), 'and the next write does win');
  const back = go(act(go(act(world(5, [9000, 0]), W(0)), 2700), { type: 'sync' }), 1300);
  const behind = go(act(back, W(0)), 3600);
  assert.match(describe(behind), /A write from either server still loses/);
}
assert.match(describe(pair(world(1), 100)), /^The database holds the newest value, x = 2/);
for (const w of [world(1, [MAX_ERROR_MS, 0]), pair(world(1, [MAX_ERROR_MS, MAX_ERROR_MS]), 100), go(act(act(freeWorld(), { type: 'push', server: 0 }), { type: 'push', server: 0 }), 100)]) {
  assert.match(describe(w), /push limit\. Sync both clocks/);
  assert.doesNotMatch(describe(w), /push A ahead/);
}

// Frame rate: one call equals 1 ms steps and uneven frames.
{
  const start = act(act(act(world(9, [3000, -1000], [0.6, -0.1]), W(0)), W(1, 333)), { type: 'sync' });
  const whole = run(start, 9000);
  for (const step of [1, 16.7, 97, 250]) {
    let w = start;
    while (w.t < 9000) w = run(w, Math.min(9000, w.t + step));
    assert.deepEqual(w, whole, `step ${step}`);
  }
}

// Free play: the lists stay short, errors stay bounded, and a long session does not break describe.
{
  let w = freeWorld();
  const types = [W(0), W(1), { type: 'push', server: 0 }, { type: 'sync' }];
  const said = new Set();
  for (let i = 0; i < 400; i++) {
    const a = types[(i * 7 + (i >> 3)) % 4];
    if (a.type !== 'write' || !writing(w, a.server)) w = act(w, a);
    said.add(describe(w).replace(/[\d:.]+/g, 'N'));
    w = go(w, 700);
    said.add(describe(w).replace(/[\d:.]+/g, 'N'));
    assert.ok(w.writes.length <= 4 && Math.abs(errorAt(w.clocks[0], w.t)) <= 10_000);
    assert.ok(nextEventAt(w) > w.t);
  }
  console.log('\nfree play descriptions:', [...said]);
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
  if (scene.id === 'agree') assert.ok(!wrong(w) && w.store.value === 2);
  else assert.ok(wrong(w), `${scene.id} ends with a lost write`);
}
console.log('\nall clock checks passed');
