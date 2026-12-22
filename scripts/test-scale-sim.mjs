// Run: node scripts/test-scale-sim.mjs
import assert from 'node:assert/strict';
import {
  act,
  cpuAverage,
  podCpu,
  SLOW_WORK_MS,
  WORK_MS,
  CHECK_MS,
  formula,
  MAX_PODS,
  MIN_PODS,
  QUEUE_CAP,
  readyPods,
  run,
  SAMPLES,
  SLOTS,
  START_MS,
  startingPods,
  WINDOW_MS,
  createWorld,
  nextEventAt,
} from '../src/components/anim/lessons/scaleSim.ts';
import { BEAT_LIMIT_MS, calm, describe, SCENES, scaledUp, SEED, stuck } from '../src/components/anim/lessons/scaleScenes.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const count = (w) => w.pods.filter((p) => p.state !== 'leaving').length;

/** Bounds that must hold after every event. */
const sane = (w) => {
  assert.ok(count(w) >= MIN_PODS && count(w) <= MAX_PODS, 'pod count stays inside the limits');
  assert.ok(w.queue.length <= QUEUE_CAP && w.history.length <= SAMPLES && w.marks.length <= 4 && w.recs.length <= WINDOW_MS / CHECK_MS + 1, 'lists stay short');
  assert.ok(new Set(w.pods.map((p) => p.pos)).size === w.pods.length && w.pods.every((p) => p.pos < MAX_PODS && p.jobs.length <= SLOTS), 'every pod and job has a place');
  assert.ok(w.pods.filter((p) => p.state === 'starting').every((p) => p.jobs.length === 0), 'a starting pod takes no work');
  return false;
};
const go = (w, ms) => run(w, w.t + ms, sane);

// One check never adds more than the default limit.
{
  let x = act(stuck(), { type: 'signal', signal: 'queue' });
  x = run(x, x.t + CHECK_MS, (y) => y.check.signal === 'queue');
  assert.ok(x.check.raw > x.check.now && x.check.now - x.check.had === Math.max(x.check.had, 4));
}
// The formula.
assert.equal(formula('cpu', 100, 3, 0), 5);
assert.equal(formula('cpu', 100, 3, 2), 5, 'starting pods count as 0%, so no second order');
assert.equal(formula('cpu', 100, 5, 0), 9);
assert.equal(formula('cpu', 63, 4, 0), 4, 'inside the tolerance');
assert.equal(formula('cpu', 10, 3, 0), 1);
assert.equal(formula('queue', 12, 3, 0), 6);
assert.equal(formula('queue', 12, 3, 3), 6, 'the queue answer does not grow with starting pods');

// The result does not depend on the size of the steps.
{
  const start = act(calm(), { type: 'spike', on: true });
  const once = run(start, start.t + 90_000);
  let w = start;
  const sizes = [1, 16, 97, 500, 33];
  for (let i = 0; w.t < once.t; i++) w = run(w, Math.min(once.t, w.t + sizes[i % sizes.length]));
  assert.deepEqual(w, once);
  let fine = start;
  while (fine.t < start.t + 4000) fine = run(fine, fine.t + 1);
  assert.deepEqual(fine, run(start, start.t + 4000));
  assert.ok(nextEventAt(once) > once.t);
}

let held = 0;
let blind = 0;
for (const seed of SEEDS) {
  // A spike: pods arrive late, the queue grows, then drains.
  let w = act(calm('cpu', seed), { type: 'spike', on: true });
  const t0 = w.t;
  let firstOrder = 0;
  let firstReady = 0;
  w = run(w, t0 + 240_000, (x) => {
    sane(x);
    if (!firstOrder && startingPods(x).length) firstOrder = x.t;
    if (!firstReady && readyPods(x).some((p) => p.from > t0)) firstReady = x.t;
    return false;
  });
  assert.ok(firstOrder - t0 <= CHECK_MS, 'the first check after the spike orders pods');
  assert.ok(firstReady - firstOrder >= START_MS * 0.9, 'capacity comes a start time later');
  assert.ok(w.peak >= 12 && w.queue.length === 0, `seed ${seed}: the queue grew (${w.peak}) and drained (${w.queue.length})`);

  // Slow partner, CPU signal: full pods, low CPU, no new pods, a queue that only grows.
  let slow = go(act(calm('cpu', seed), { type: 'slow', on: true }), 60_000);
  const early = slow.queue.length;
  const pods = count(slow);
  const checks = slow.checks;
  slow = run(slow, slow.t + 120_000, (x) => {
    assert.ok(x.checks === checks || x.check.outcome !== 'add', 'no check adds a pod once the partner is slow');
    return sane(x);
  });
  assert.ok(pods <= MIN_PODS + 1 && count(slow) <= pods, `seed ${seed}: ${pods} -> ${count(slow)} pods`);
  assert.ok(cpuAverage(slow) <= 35 && slow.queue.length > early, `seed ${seed}: CPU ${cpuAverage(slow)}, queue ${early} -> ${slow.queue.length}`);
  blind += go(slow, 600_000).queue.length > 40 ? 1 : 0;

  // The same slow partner with the queue signal: more pods, and the queue empties.
  let fix = go(act(stuck(seed), { type: 'signal', signal: 'queue' }), 200_000);
  assert.ok(count(fix) > MIN_PODS && fix.queue.length <= 12, `seed ${seed}: ${count(fix)} pods, queue ${fix.queue.length}`);
  assert.ok(cpuAverage(fix) <= 35, 'CPU stays low all the way');

  // Scale down: the window keeps the pods over a short dip. Without the window the queue comes back.
  const up = scaledUp(seed);
  const dip = (windowMs) => {
    let x = go(act({ ...up, windowMs }, { type: 'spike', on: false }), 90_000);
    const pods = count(x);
    x = go(act(x, { type: 'spike', on: true }), 75_000);
    return { pods, peak: x.peak };
  };
  const kept = dip(WINDOW_MS);
  const dropped = dip(0);
  assert.equal(kept.pods, count(up), 'the window keeps every pod');
  assert.ok(dropped.pods < kept.pods && dropped.peak > kept.peak, `seed ${seed}: without the window ${dropped.pods} pods, peak ${dropped.peak} against ${kept.peak}`);
  held = Math.max(held, kept.peak);
  // After a long calm, the pods do go away.
  assert.ok(count(go(act(up, { type: 'spike', on: false }), WINDOW_MS + 60_000)) <= MIN_PODS + 1, 'normal traffic sometimes needs a fourth pod');
}
console.log(`${SEEDS.length} seeds. CPU signal: queue over 40 after 13 minutes in ${blind}. Largest queue after a short dip with the window: ${held}`);
assert.ok(blind === SEEDS.length);

for (const seed of [SEED, ...SEEDS]) assert.ok(describe(calm('cpu', seed)).length <= 200);

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = w;
    const watch = beat.watch(start);
    console.log('  >', watch);
    for (const a of beat.act?.(start) ?? []) w = act(w, a);
    // The limit counts from after the actions: a scene may skip time.
    w = run(w, w.t + BEAT_LIMIT_MS, (x) => (sane(x), beat.done(x, start)));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    const saw = beat.saw(w, start);
    console.log(`  < [${Math.round((w.t - start.t) / 100) / 10} s cluster, ${Math.round((w.t - start.t) / 600) / 10} s at 1x]`, saw);
    assert.ok(watch.length <= 200 && saw.length <= 200, `caption too long: ${Math.max(watch.length, saw.length)}`);
  }
}
// Free play: every mix of controls has a description, and the bounds hold when they change often.
let w = createWorld(SEED);
for (let i = 0; i < 48; i++) {
  w = act(w, { type: 'spike', on: !!(i & 1) });
  w = act(w, { type: 'slow', on: !!(i & 2) });
  w = act(w, { type: 'signal', signal: i & 4 ? 'queue' : 'cpu' });
  w = go(w, i % 7 === 0 ? 400_000 : 40_000);
  assert.ok(describe(w).length > 0 && describe(w).length <= 200, describe(w));
}
// A leaving pod takes no new job, and keeps each job until that job ends.
{
  let x = scaledUp();
  x = run(act(x, { type: 'spike', on: false }), x.t + 400_000, (y) => y.pods.some((p) => p.state === 'leaving'));
  const leaving = x.pods.filter((p) => p.state === 'leaving');
  assert.ok(leaving.length, 'a pod leaves while it still has jobs');
  for (const pod of leaving) {
    const ends = new Map(pod.jobs.map((j) => [j.id, j.at]));
    run(x, x.t + 60_000, (y) => {
      const now = y.pods.find((p) => p.no === pod.no);
      for (const [id, at] of ends) if (y.t < at) assert.ok(now?.jobs.some((j) => j.id === id), 'the job stays until it ends');
      assert.ok(!now || now.jobs.every((j) => ends.has(j.id)), 'no new job');
      if (y.t >= Math.max(...ends.values())) assert.ok(!now, 'then the pod goes');
      return false;
    });
  }
}
// The CPU average ignores starting pods.
{
  const x = run(act(calm(), { type: 'spike', on: true }), calm().t + CHECK_MS, (y) => startingPods(y).length > 0);
  const ready = readyPods(x);
  assert.equal(cpuAverage(x), Math.round(ready.reduce((n, p) => n + podCpu(p), 0) / ready.length));
  assert.equal(cpuAverage(x), 100);
}
// A slow job does the same CPU work as a fast one: it only adds waiting.
{
  const x = go(act(calm(), { type: 'slow', on: true }), 120_000);
  assert.equal(cpuAverage(x), 33);
  assert.ok(Math.abs(SLOW_WORK_MS / 3 - WORK_MS) < 1);
}
// `add` always means that a pod was created.
for (const seed of SEEDS) {
  let x = createWorld(seed);
  for (let i = 0; i < 30; i++) {
    x = act(x, { type: 'spike', on: (seed + i) % 3 === 0 });
    x = act(x, { type: 'signal', signal: (seed * i) % 2 ? 'queue' : 'cpu' });
    x = run(x, x.t + 20_000 + ((seed * i * 977) % 90_000), (y) => {
      if (y.check?.t === y.t && y.check.outcome === 'add') assert.ok(y.pods.some((p) => p.state === 'starting' && p.from === y.t) && y.check.now > y.check.had);
      return false;
    });
  }
}
/** Eight places: three ready pods and five that are leaving with a long job. */
const blocked = () => {
  const x = createWorld(SEED, 'queue');
  for (let pos = 3; pos < MAX_PODS; pos++) x.pods.push({ no: pos + 1, pos, state: 'leaving', from: 0, readyAt: 0, jobs: [{ id: 1000 + pos, slot: 0, from: 0, at: 60_000, duty: 1 }] });
  x.queue = Array.from({ length: 30 }, (_, i) => 2000 + i);
  return x;
};
{
  const x = run(blocked(), CHECK_MS);
  assert.equal(x.check.outcome, 'wait');
  assert.equal(x.check.now, x.check.had);
}
// Free play text is true to the state.
{
  const base = calm();
  const queued = (n) => Array.from({ length: n }, (_, i) => 5000 + i);
  const pods = (n, jobs = 4) => Array.from({ length: n }, (_, pos) => ({ no: pos + 1, pos, state: 'ready', from: 0, readyAt: 0, jobs: Array.from({ length: jobs }, (_, slot) => ({ id: pos * 4 + slot, slot, from: 0, at: 1e9, duty: 1 })) }));
  const say = (over) => describe({ ...base, check: null, ...over });
  const held = (signal) => ({ t: base.t, signal, reading: 0, raw: 1, had: 8, now: 8, outcome: 'hold', holdUntil: base.t + 1000 });
  // At the maximum: never advise to switch the signal, and name only causes that are on.
  const max = { pods: pods(MAX_PODS).map((p) => ({ ...p, jobs: p.jobs.map((j) => ({ ...j, duty: 1 / 3 })) })), queue: queued(20) };
  assert.ok(say({ ...max, slow: true }).includes('partner fast') && !say({ ...max, slow: true }).includes('spike') && !say({ ...max, slow: true }).includes('Switch'));
  assert.ok(say({ ...max, spike: true }).includes('End the spike') && !say({ ...max, spike: true }).includes('partner'));
  assert.ok(say(max).includes('draining') && !/spike|partner/.test(say(max)));
  assert.ok(say({ pods: pods(3), queue: queued(20) }).startsWith('The queue is draining'));
  // Fewer pods: it is the signal that asks, not the load.
  for (const [signal, name] of [['cpu', 'CPU'], ['queue', 'queue']]) {
    const text = say({ pods: pods(8, 2), check: held(signal) });
    assert.ok(text.startsWith(`The ${name} signal asks for fewer`) && !text.includes('load needs'), text);
  }
  assert.ok(say({ pods: pods(8, 2), check: held('queue') }).includes('empty queue does not show'));
  assert.ok(say({ signal: 'queue', pods: pods(3, 2) }).includes('empty queue does not show'));
  assert.ok(!say({ pods: pods(3), queue: queued(3) }).includes('keep up'));
  assert.ok(say({ pods: pods(3, 2) }).includes('keep up'));
  for (const signal of ['cpu', 'queue']) for (const o of [max, { pods: pods(8, 2), check: held(signal) }, { pods: pods(3, 2) }]) assert.ok(say({ signal, ...o }).length <= 200);
}
// Scale down: after the skip the pods leave within 90 s of cluster time, about 15 s at 1x.
for (const seed of SEEDS) {
  const up = scaledUp(seed);
  const beat = SCENES[3].beats[2];
  let x = up;
  for (const a of beat.act(up)) x = act(x, a);
  const skipped = x.t;
  assert.equal(count(x), count(up), `seed ${seed}: the skip itself removes nothing`);
  x = run(x, x.t + BEAT_LIMIT_MS, (y) => beat.done(y, up));
  assert.ok(beat.done(x, up) && x.t - skipped <= 90_000, `seed ${seed}: ${count(x)} pods after ${x.t - skipped}`);
}
console.log('\nok');
