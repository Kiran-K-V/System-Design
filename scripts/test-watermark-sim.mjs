// Run: node scripts/test-watermark-sim.mjs
import assert from 'node:assert/strict';
import { create, HELD_MAX, LONG_WAIT, nextEventAt, run, SHORT_WAIT, sourceWm, winAt, windowOf, act } from '../src/components/anim/lessons/watermarkSim.ts';
import { BEAT_LIMIT_MS, freeWorld, sceneAct, SCENES, STREAM, WITH_OFFLINE, describe } from '../src/components/anim/lessons/watermarkScenes.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** Steps event by event and checks the watermark rules after each one. */
function walk(w, until) {
  for (;;) {
    const before = w;
    if (nextEventAt(w) > until) break;
    w = run(w, until, () => true);
    assert.ok(w.wm >= before.wm, 'the watermark never moves back');
    const active = w.sources.filter((s) => !s.idle);
    if (w.mode === 'watermark' && active.length) assert.ok(w.wm >= Math.min(...active.map((s) => sourceWm(w, s))), 'the watermark is at least the minimum of the active sources');
    for (const x of w.windows) {
      const passed = (w.mode === 'clock' ? w.t : w.wm) >= (x.index + 1) * 10_000 - 1;
      if (x.chips.length) assert.equal(x.closedAt !== null, passed, 'a window closes exactly when the line reaches its end');
      const old = before.windows.find((y) => y.index === x.index);
      if (old?.closedAt != null) assert.equal(x.chips.length, old.chips.length, 'a closed window takes nothing more');
    }
    const sizes = [w.late.length, w.recent.length, w.windows.length, Math.max(...w.sources.map((s) => s.queue.length)), w.flights.length];
    assert.ok(sizes.every((n, i) => n <= [4, 8, 8, HELD_MAX + 3, 44][i]), 'no list grows without limit: ' + sizes);
  }
  return w;
}

// Every scene beat ends, and the printed captions are the ones the reader sees.
for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = w;
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = sceneAct(w, a);
    w = run(w, w.t + BEAT_LIMIT_MS, (x) => beat.done(x, start));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    walk(sceneAct(start, beat.act?.(start)[0] ?? { type: 'wait', ms: start.wait }), w.t);
    const saw = beat.saw(w, start);
    console.log(`  < [${Math.round(w.t - (beat.act?.(start)[0]?.type === 'replay' ? 0 : start.t))} ms]`, saw);
    assert.ok(saw.length <= 330 && beat.watch(start).length <= 330, `caption too long: ${saw.length}`);
  }
}

// The claims of the scenes.
const counts = (w) => [0, 1].map((i) => winAt(w, i).chips.length);
const truths = (w) => [0, 1].map((i) => winAt(w, i).truth);
const stream = (plan) => [{ name: 'Phones', plan, every: 3000 }];
{
  const c = run(create(stream(STREAM), { mode: 'clock' }), 24_000);
  assert.deepEqual([counts(c), truths(c)], [[3, 5], [5, 4]], 'arrival time counts events in the wrong window');
  const m = run(create(stream(STREAM)), 26_000);
  assert.deepEqual(counts(m), [5, 4], 'event time with a watermark counts right');
  assert.equal(m.lateCount, 0);
  // Literal times: the event stamped 13 arrives at 16.5 s and puts the watermark at 9 999.
  const first = run(create(stream(STREAM)), 26_000, (w) => winAt(w, 0)?.closedAt != null);
  assert.deepEqual([first.t, winAt(first, 0).closedAt, first.wm], [16_500, 16_500, 9999]);
  const short = run(create(stream(WITH_OFFLINE), { wait: SHORT_WAIT }), 40_000);
  const long = run(create(stream(WITH_OFFLINE), { wait: LONG_WAIT }), 40_000);
  assert.deepEqual([winAt(short, 0).chips.length, short.lateCount], [5, 1]);
  assert.deepEqual([winAt(long, 0).chips.length, long.lateCount], [6, 0]);
  assert.ok(winAt(long, 0).closedAt > winAt(short, 0).closedAt + 8000, 'a longer wait gives results later');
}

// The result does not depend on the frame rate.
for (const scene of SCENES) {
  let a = scene.setup();
  if (scene.id === 'quiet') a = act(act(a, { type: 'hold', src: 1, on: true }), { type: 'idleness', on: true });
  const end = a.t + 30_000;
  let b = a;
  while (b.t < end) b = run(b, Math.min(end, b.t + 1));
  assert.deepEqual(run(a, end), b, `${scene.id}: 1 ms steps match one call`);
}

// Free play over many seeds. A new wait restarts the job, so an old event sent at once is dropped with 3 s and counted with 15 s.
const pairOf = (w, seed) => {
  w.sources.forEach((s, i) => (s.rng = seed * 31 + i));
  return w;
};
/** Sends one old event and follows it to the job. */
function old(w) {
  const sent = act(w, { type: 'old' });
  const flight = sent.flights.at(-1);
  assert.ok(flight.old);
  const after = run(sent, sent.t + 5000, (x) => !x.flights.some((f) => f.id === flight.id));
  const hit = after.recent.find((c) => c.id === flight.id);
  assert.ok(hit, 'the old event arrived');
  return { after, hit };
}
for (const from of [freeWorld(), sceneAct(freeWorld(), { type: 'wait', ms: LONG_WAIT })]) {
  const long = old(sceneAct(from, { type: 'wait', ms: LONG_WAIT }));
  assert.equal(long.hit.missed, false, '15 s: counted at once');
  assert.ok(winAt(long.after, windowOf(long.hit.stamp)).chips.some((c) => c.id === long.hit.id));
  const short = old(sceneAct(sceneAct(from, { type: 'wait', ms: LONG_WAIT }), { type: 'wait', ms: SHORT_WAIT }));
  assert.equal(short.hit.missed, true, '3 s: dropped');
  assert.equal(winAt(short.after, windowOf(short.hit.stamp)).missed, 1, 'the window counts what it missed');
}
assert.match(describe(sceneAct(freeWorld(), { type: 'wait', ms: LONG_WAIT })), /restarts the job/);
let dropped = 0;
let caught = 0;
for (const seed of SEEDS) {
  for (const wait of [SHORT_WAIT, LONG_WAIT]) {
    const w = walk(pairOf(freeWorld(wait), seed), 70_000 + seed * 137);
    const { hit } = old(w);
    if (wait === SHORT_WAIT) dropped += hit.missed;
    else caught += !hit.missed;
  }
}
console.log(`\nold event: dropped with 3 s wait in ${dropped} of ${SEEDS.length}, counted with 15 s wait in ${caught} of ${SEEDS.length}`);
assert.equal(dropped, SEEDS.length);
assert.equal(caught, SEEDS.length);

// The count of missed events is kept although only 4 are drawn.
{
  let w = freeWorld();
  for (let i = 0; i < 6; i++) w = old(w).after;
  assert.equal(w.late.length, 4);
  assert.equal(w.windows.reduce((n, x) => n + x.missed, 0), 6);
}

// Stuck source, no idle detection: after release nothing is lost, however long it was stuck.
const minOfBoth = (w) => Math.min(...w.sources.map((s) => sourceWm(w, s)));
for (const seed of SEEDS.slice(0, 10)) {
  for (const stuck of [5, 20, 45, 60, 130, 300]) {
    let w = pairOf(freeWorld(), seed);
    w = walk(act(w, { type: 'hold', src: 1, on: true }), w.t + stuck * 1000);
    assert.ok(w.sources[1].queue.length <= HELD_MAX + 1, 'a full source creates no more events');
    const back = walk(act(w, { type: 'hold', src: 1, on: false }), w.t + 30_000);
    assert.equal(back.lateCount, 0, `stuck ${stuck} s, seed ${seed}: nothing is lost`);
    assert.equal(back.sources[1].queue.length, 0);
    assert.ok(back.wm >= minOfBoth(back) && back.wm > back.t - 20_000, 'the watermark has caught up');
  }
  // Stuck, let go, stuck and let go again during the recovery.
  let w = pairOf(freeWorld(), seed);
  for (const [on, ms] of [[true, 60_000], [false, 2000], [true, 5000], [false, 300], [true, 100], [false, 30_000]]) w = walk(act(w, { type: 'hold', src: 1, on }), w.t + ms);
  const again = act(act(act(w, { type: 'hold', src: 1, on: true }), { type: 'hold', src: 1, on: false }), { type: 'hold', src: 1, on: true });
  assert.ok(again.flights.every((f) => f.src !== 1 || f.sent), 'an event that has not left stays with a stuck source');
  let mid = run(act(pairOf(freeWorld(), seed), { type: 'hold', src: 1, on: true }), 94_000);
  mid = act(act(run(act(mid, { type: 'hold', src: 1, on: false }), mid.t + 500), { type: 'hold', src: 1, on: true }), { type: 'idleness', on: false });
  assert.ok(mid.sources[1].queue.length > 10 && mid.flights.every((f) => f.src !== 1 || f.sent), 'an event that has not left stays with a stuck source');
  assert.equal(w.lateCount, 0, 'holding again during a recovery loses nothing');
}

// With idle detection, windows close without the stuck source, and its held events are lost.
for (const seed of SEEDS.slice(0, 15)) {
  let w = pairOf(freeWorld(), seed);
  w = run(act(w, { type: 'hold', src: 1, on: true }), w.t + 6000);
  const stuckAt = w.wm;
  w = walk(w, w.t + 20_000);
  assert.equal(w.wm, stuckAt, 'a stuck source holds the watermark');
  assert.match(describe(w), /stuck, so the watermark stays/);
  assert.match(describe(act(w, { type: 'hold', src: 1, on: false })), /held events are arriving in order. The watermark waited/);
  const idle = walk(act(w, { type: 'idleness', on: true }), w.t + 3000);
  assert.ok(idle.wm > stuckAt + 15_000, 'idle detection lets it move');
  assert.match(describe(idle), /marked idle/);
  const lost = idle.lateCount;
  const release = act(idle, { type: 'hold', src: 1, on: false });
  assert.match(describe(release), /held events are arriving.*missed/);
  const back = walk(release, idle.t + 30_000);
  assert.ok(back.lateCount >= lost + 3, 'the held events come too late');
  assert.equal(back.sources[1].idle, false, 'a recovered source is no longer idle');
  assert.equal(back.wm, minOfBoth(back), 'the watermark is again the minimum of both');
  // Idle detection left on in normal traffic drops nothing extra.
  const calm = walk(act(pairOf(freeWorld(), seed), { type: 'idleness', on: true }), 90_000);
  assert.ok(calm.sources.every((s) => !s.idle), 'a healthy source is never idle');
}

// Scene 4, beat 2: it lasts at least 3 real seconds (2 s simulated per real second), and B was silent for over 8 s.
{
  const scene = SCENES[3];
  let w = scene.setup();
  w = run(sceneAct(w, scene.beats[0].act(w)[0]), w.t + BEAT_LIMIT_MS, (x) => scene.beats[0].done(x, w));
  const start = w;
  assert.ok(start.t - start.sources[1].lastAt >= 8000);
  w = run(act(start, scene.beats[1].act(start)[0]), start.t + BEAT_LIMIT_MS, (x) => scene.beats[1].done(x, start));
  assert.ok(w.t - start.t >= 6000);
  assert.match(scene.beats[1].saw(w, start), /from 0 to 10 s closed with 5, which is complete.*from 10 to 20 s closed with 2: it lacks 3 events/);
}
console.log('all checks pass');
