// Run: node scripts/test-batch-sim.mjs
import assert from 'node:assert/strict';
import { BASE_MS, BUDGET, HISTORY_MS, LANES, LONG, MOVE_MS, QUEUE_MAX, READ_MS, SCHED_MS, SENT_MAX, WRITE_MS, act, booked, current, ease, need, nextEventAt, run } from '../src/components/anim/lessons/batchSim.ts';
import { BEAT_LIMIT_MS, SCENES, describe, fourRequests, freeWorld, longArrives } from '../src/components/anim/lessons/batchScenes.ts';

/** Watches every event of a run and checks what must always hold. */
function checker() {
  const seen = new Map();
  const planned = new Set();
  return (w) => {
    assert.ok(booked(w) <= w.memory, 'booked memory is never above the limit');
    assert.ok(w.queue.length <= QUEUE_MAX && w.sent.length <= SENT_MAX && w.lanes.length === LANES);
    const places = [...w.queue, ...w.lanes.filter((id) => id !== null)];
    assert.equal(new Set(places).size, places.length, 'no request is in two places');
    for (const r of w.requests) {
      const old = seen.get(r.id);
      assert.ok(r.read <= r.prompt && r.made <= r.out && r.out <= r.maxOut);
      assert.ok(r.made === 0 || r.read === r.prompt, 'no answer token before the whole prompt is read');
      if (old) {
        assert.ok(r.made - old.made === 0 || r.made - old.made === 1, 'at most one token per iteration');
        assert.ok(r.read >= old.read);
      }
      seen.set(r.id, { made: r.made, read: r.read, joinedAt: r.joinedAt, sentAt: r.sentAt });
    }
    // Every request that left the line and the places was fully answered.
    for (const [id, r] of seen) if (!places.includes(id)) assert.ok(r.sentAt !== null, `request ${id} was lost`);
    const joined = [...seen].filter(([, r]) => r.joinedAt !== null).map(([id]) => id);
    for (const id of w.queue) assert.ok(joined.every((j) => j < id), 'first come, first served');
    const it = current(w);
    if (it && !planned.has(it.n)) {
      planned.add(it.n);
      const reads = it.work.filter((x) => x.kind === 'read');
      const writes = it.work.filter((x) => x.kind === 'write');
      const tokens = reads.reduce((s, x) => s + x.read, 0);
      assert.equal(it.end - it.start, BASE_MS + READ_MS * tokens + WRITE_MS * (it.work.length - reads.length), 'iteration time');
      assert.ok(it.work.length >= 1 && it.work.length <= LANES);
      if (w.prompting === 'chunked') assert.ok(writes.length + tokens <= BUDGET, 'the token budget holds');
      for (const x of reads) if (w.prompting === 'whole') assert.equal(x.before + x.read, x.prompt, 'the whole prompt in one iteration');
    }
    assert.ok(w.iterations.length <= HISTORY_MS / (BASE_MS + SCHED_MS) + 4 && w.requests.length <= QUEUE_MAX + LANES * 2 + SENT_MAX, 'state stays bounded');
    return false;
  };
}

const freeze = (x) => (typeof x === 'object' && x ? (Object.values(x).forEach(freeze), Object.freeze(x)) : x);
const same = (a, b) => assert.deepEqual(a, b);

// Scenes: every beat ends, and the story of each one is true.
for (const scene of SCENES) {
  let w = scene.setup();
  const check = checker();
  check(w);
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = freeze(structuredClone(w));
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = act(w, a);
    w = run(w, start.t + BEAT_LIMIT_MS, (x) => (check(x), beat.done(x, start)));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    assert.ok(w.t - start.t >= 75, `${scene.id}: beat is over before it can be seen`);
    same(run(start, w.t), w);
    same(run(run(start, start.t + (w.t - start.t) / 3), w.t), w);
    console.log(`  < [${Math.round(w.t - start.t)} ms]`, beat.saw(w, start));
  }
}

const trace = (w, until = 3000) => {
  const log = [];
  run(w, until, (x) => {
    for (const it of x.iterations) if (it.done && it.end === x.t) log.push([it.n, 'end']);
    for (const r of x.requests) if (r.sentAt === x.t) log.push([r.name, 'sent']);
    return false;
  });
  return log.map(([a, b]) => `${a}:${b}`);
};
const sentAfter = (log, name) => log.slice(0, log.indexOf(`${name}:sent`)).filter((s) => s.endsWith(':end')).length;
const gate = trace(fourRequests(12, 'iteration', 176));
assert.deepEqual(['A', 'B', 'C', 'D'].map((n) => sentAfter(gate, n)), [4, 2, 5, 6], 'the four-request story of the lesson');
const whole = trace(fourRequests(24, 'request'));
assert.deepEqual(['A', 'B', 'C', 'D'].map((n) => sentAfter(whole, n)), [4, 4, 4, 6]);
const join = trace(fourRequests(24));
assert.deepEqual(['A', 'B', 'C', 'D'].map((n) => sentAfter(join, n)), [4, 2, 3, 4]);

const [w1, w2] = [run(longArrives('whole'), 3000), run(longArrives('chunked'), 3000)];
const pick = (w, name) => w.requests.find((r) => r.name === name);
const [a1, a2] = [run(longArrives('whole'), 1000), run(longArrives('chunked'), 1000)];
assert.ok(pick(a2, 'A').maxGap < 160 && pick(a1, 'A').maxGap > 300, 'chunks shrink the stall');
assert.ok(pick(a2, 'C').firstTokenAt > pick(a1, 'C').firstTokenAt, 'chunks delay the first token of the long prompt');
assert.ok(current(w1) === null && current(w2) === null, 'scripted traffic ends');
assert.equal(nextEventAt(w1), Infinity);

// A whole batch leaves at once: everyone flies from its own place, not from another slot of the tray.
const released = run(fourRequests(24, 'request'), 3000, (w) => w.sent.length === 3);
assert.deepEqual(released.sent.map((id) => released.requests.find((r) => r.id === id).from), [0, 1, 2].map((i) => ({ at: 'lane', i })));

// A request in the line never jumps, even when a new move starts before the last one ended.
const slotOf = (r, t) => (r.from.at === 'queue' && r.place.at === 'queue' ? r.from.i + (r.place.i - r.from.i) * ease((t - r.movedAt) / MOVE_MS) : null);
for (let from = 0; from < 100; from += 5) {
  let w = run(freeWorld(), 200 + from);
  for (let i = 0; i < 400; i++) {
    const before = w;
    if (i % 40 === 0) w = act(w, { type: 'short' });
    w = run(w, w.t + 1);
    for (const r of before.requests) {
      const [a, b] = [slotOf(r, before.t), slotOf(w.requests.find((x) => x.id === r.id) ?? r, w.t)];
      if (a !== null && b !== null) assert.ok(Math.abs(a - b) < 0.4, `${r.name} jumps in the line`);
    }
  }
}

// Free play: many seeds and action orders, ten simulated minutes.
const ACTIONS = [{ type: 'short' }, { type: 'long' }, { type: 'prompting', to: 'chunked' }, { type: 'prompting', to: 'whole' }];
const said = new Set();
for (let seed = 1; seed <= 12; seed++) {
  let rng = seed;
  const rand = () => (rng = (rng * 48271) % 2147483647) / 2147483647;
  let w = freeWorld();
  w.supply = seed;
  const check = checker();
  check(w);
  const minutes = seed === 1 ? 10 : 1;
  while (w.t < minutes * 60_000) {
    const before = freeze(structuredClone(w));
    const a = ACTIONS[Math.floor(rand() * ACTIONS.length)];
    w = act(before, a);
    check(w);
    const until = w.t + 20 + rand() * 900;
    const whole = run(w, until, check);
    if (rand() < 0.05) same(run(run(w, w.t + (until - w.t) * rand()), until), run(w, until));
    w = whole.t < until ? run(whole, until) : whole;
    w = structuredClone(w);
    assert.ok(current(w), 'free play is never empty');
    said.add(describe(w).replace(/\d+|\b[A-Z]\b/g, '#'));
  }
}
console.log(`\nfree play sentences:\n  ${[...said].join('\n  ')}`);
assert.ok(need(LONG) <= freeWorld().memory, 'a long prompt can always join');
console.log('\nbatch sim ok');
