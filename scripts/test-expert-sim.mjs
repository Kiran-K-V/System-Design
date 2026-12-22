// Run: node scripts/test-expert-sim.mjs
import assert from 'node:assert/strict';
import * as E from '../src/components/anim/lessons/expertSim.ts';
import { BEAT_LIMIT_MS, describe, freeWorld, SCENES } from '../src/components/anim/lessons/expertScenes.ts';

const { act, createWorld, run, nextEventAt, linesOf, stepMsFor, copyOn, defaultPlaces } = E;
const TOTAL = E.GPUS * E.PER_GPU;

function check(w) {
  const s = w.step;
  assert.equal(s.tokens.length, TOTAL);
  assert.equal(new Set(s.tokens.map((k) => `${k.home}-${k.slot}`)).size, TOTAL, 'every home place has one token');
  assert.equal(s.lines.reduce((a, b) => a + b), TOTAL, 'all-to-all out loses nothing');
  s.lines.forEach((n, g) => {
    const places = s.tokens.filter((k) => k.gpu === g).map((k) => k.place).sort((a, b) => a - b);
    assert.deepEqual(places, [...Array(n).keys()], 'one token per place in a line');
    assert.ok(n <= 8, 'a line fits the drawing');
  });
  for (const k of s.tokens) {
    assert.ok(w.config.places[k.gpu].includes(k.expert), 'a token goes to a GPU that holds its expert');
    assert.ok(k.leaveAt >= s.leave && k.arriveAt <= s.arrive + 1e-9, 'all arrive before work starts');
    assert.ok(k.backAt >= s.workDone && k.homeAt <= s.end + 1e-9, 'all return after the longest line and before the end');
    assert.ok(k.leaveAt >= s.routeAt + E.ROUTE_MS && k.homeAt > k.backAt && k.arriveAt > k.leaveAt);
    assert.equal(k.workAt, s.arrive + k.place * E.WORK_MS, 'one token at a time, in line order');
    for (const o of s.tokens) if (o.gpu === k.gpu && o.place > k.place) assert.ok(o.backAt < k.backAt, 'the end of a line leaves first');
    assert.ok(k.workAt >= s.arrive && k.doneAt <= s.workDone);
  }
  for (let e = 0; e < E.EXPERTS.length; e++) {
    const per = E.holders(w.config.places, e).map((g) => s.tokens.filter((k) => k.expert === e && k.gpu === g).length);
    assert.ok(per.length >= 1 && Math.max(...per) - Math.min(...per) <= 1, 'copies split evenly');
    assert.equal(per.reduce((a, b) => a + b), E.tokensFor(s.hot, e));
  }
  assert.equal(s.end - s.leave, stepMsFor(s.lines), 'step time = travel + longest line + travel');
  assert.equal(w.sent - w.returned, w.t >= s.end ? 0 : TOTAL, 'every token returns exactly once');
  assert.ok(w.history.length <= E.KEPT && w.glides.length <= 2);
}

// The numbers the lesson and captions rely on.
const places = defaultPlaces();
assert.deepEqual(linesOf({ hot: false, places }), [4, 4, 4, 4]);
assert.deepEqual(linesOf({ hot: true, places }), [3, 8, 3, 2]);
const moved = act(createWorld(1, true), { type: 'move', expert: 3, to: 3 }).want;
const copied = act(createWorld(1, true), { type: 'copy' }).want;
assert.deepEqual(linesOf(moved), [3, 7, 3, 3]);
assert.deepEqual(linesOf(copied), [3, 5, 3, 5]);
assert.equal(copyOn(copied), 3, 'the copy goes to the lightest GPU');
console.log('step ms: even', stepMsFor(linesOf({ hot: false, places })), 'hot', stepMsFor(linesOf({ hot: true, places })), 'moved', stepMsFor(linesOf(moved)), 'copy', stepMsFor(linesOf(copied)));

const ACTIONS = [{ type: 'traffic', hot: true }, { type: 'traffic', hot: false }, { type: 'copy' }, { type: 'remove' }];
for (let seed = 1; seed <= 100; seed++) {
  let r = seed;
  const rand = () => (r = (r * 48271) % 2147483647) / 2147483647;
  let w = createWorld(seed, seed % 2 === 0);
  for (let i = 0; i < 60; i++) {
    const before = JSON.stringify(w);
    const a = w.t + rand() * 40;
    const b = a + rand() * 80;
    const split = run(run(w, a), b);
    assert.deepEqual(split, run(w, b), 'run split equals run whole');
    const action = ACTIONS[Math.floor(rand() * ACTIONS.length)];
    const next = act(split, action);
    assert.equal(JSON.stringify(w), before, 'input not mutated');
    assert.deepEqual(next.step, split.step, 'a step in flight keeps its routing');
    w = run(next, next.t + 1, (x) => (check(x), false));
    check(w);
    assert.ok(nextEventAt(w) > w.t);
    assert.ok(describe(w).length > 20);
  }
}

{
  let w = freeWorld();
  w = act(act(w, { type: 'traffic', hot: true }), { type: 'copy' });
  w = run(w, 10 * 60 * 1000 * 10);
  assert.ok(JSON.stringify(w).length < 6000, 'state stays bounded');
  check(w);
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
    check(w);
    console.log(`  < [${Math.round(w.t - start.t)} ms]`, beat.saw(w, start));
  }
}

console.log('\nfree play');
let w = freeWorld();
for (const a of [null, ACTIONS[0], ACTIONS[2], ACTIONS[1], ACTIONS[3]]) {
  if (a) w = act(w, a);
  console.log('  ', describe(w));
  w = run(w, w.t + 200);
  console.log('  ', describe(w));
}
console.log('\nok');
