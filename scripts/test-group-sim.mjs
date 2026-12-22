// Run: node scripts/test-group-sim.mjs
import assert from 'node:assert/strict';
import { act, endOf, lag, moving, NAMES, nextEventAt, owned, partitionOfKey, JUMP_MS, PARTITIONS, READY_MS, run, stalled, TIMEOUT_MS, totalLag, uncommitted, world } from '../src/components/anim/lessons/groupSim.ts';
import { BEAT_LIMIT_MS, describe, freeWorld, SCENES } from '../src/components/anim/lessons/groupScenes.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** Rules that must hold after every event. */
const check = (w) => {
  for (const p of w.parts) {
    assert.ok(p.committed <= p.pos && p.pos <= endOf(p), 'bookmark <= position <= end');
    for (const [i, r] of p.recs.entries()) assert.equal(partitionOfKey(r.key), p.id, `key ${r.key} stays in its partition (${p.base + i})`);
    if (p.owner !== null) assert.ok(w.consumers[p.owner].member, 'only a member owns a partition');
    assert.ok(p.recs.length <= 48);
  }
  for (const c of w.consumers) if (c.job) assert.ok(c.job.from >= w.parts[c.job.part].readyAt, 'no record starts before the new owner is ready');
  const jobs = w.consumers.flatMap((c) => (c.job ? [c.job.part] : []));
  assert.equal(new Set(jobs).size, jobs.length, 'one reader per partition');
  return false;
};

for (const seed of SEEDS) {
  // Healthy: everyone keeps up and nothing is read twice.
  let w = run(world(seed), 30_000, check);
  assert.equal(w.rereads, 0);
  assert.ok(w.parts.every((p) => lag(p) <= 3), 'healthy group keeps up');
  NAMES.forEach((_, id) => assert.equal(owned(w, id).length, PARTITIONS / 3));

  // Crash at different moments.
  const victim = seed % 3;
  w = run(w, 30_000 + seed * 97, check);
  const mine = owned(w, victim).map((p) => p.id);
  const lost = uncommitted(w, victim);
  const others = w.parts.filter((p) => !mine.includes(p.id)).map((p) => p.id);
  const before = w;
  w = act(w, { type: 'crash', id: victim });
  const lastBeat = w.consumers[victim].lastBeat;
  w = run(w, lastBeat + TIMEOUT_MS - 1, check);
  assert.ok(w.consumers[victim].member, 'not noticed before the timeout');
  for (const id of mine) {
    assert.equal(w.parts[id].pos, before.parts[id].pos, 'its partitions stand still');
    assert.ok(lag(w.parts[id]) > lag(before.parts[id]), 'and their lag grows');
  }
  for (const id of others) assert.ok(w.parts[id].pos > before.parts[id].pos, 'the others keep reading');
  w = run(w, lastBeat + TIMEOUT_MS, check);
  assert.ok(!w.consumers[victim].member);
  assert.deepEqual(moving(w).map((p) => p.id), mine, 'only the dead consumer’s partitions move');
  const taken = w.parts[mine[0]].move.at;
  w = run(w, taken, check);
  for (const id of mine) {
    const p = w.parts[id];
    assert.equal(p.pos, p.committed, 'the new reader starts at the bookmark');
    assert.equal(p.readyAt, taken + READY_MS);
  }
  assert.ok(w.parts.every((p) => p.hurt === mine.includes(p.id)), 'the focus is on the dead consumer’s partitions');
  assert.equal(nextEventAt({ ...w, nextProduce: Infinity, consumers: [] }), taken + READY_MS, 'ready is an event');
  w = run(w, w.t + 1000, check);
  assert.equal(moving(w).length, 0);
  w = run(w, w.t + 8000, check);
  assert.equal(w.rereads, lost, `exactly the uncommitted records run twice (seed ${seed})`);
  assert.ok(w.parts.every((p) => lag(p) <= 3), 'lag drains with two consumers');
  assert.ok(w.parts.every((p) => !p.hurt), 'the focus ends when the group has caught up');

  // Return: two partitions move, nothing more is read twice.
  w = act(w, { type: 'restart', id: victim });
  const movingNow = moving(w).length;
  assert.equal(movingNow, 2);
  assert.ok(w.parts.every((p) => !p.hurt), 'a planned handover is no failure');
  const kept = w.parts.filter((p) => !p.move && p.pending === null).map((p) => p.pos);
  w = run(w, w.t + 3000, check);
  assert.ok(kept.length === 4 && moving(w).length === 0);
  NAMES.forEach((_, id) => assert.equal(owned(w, id).length, 2));
  assert.equal(w.rereads, lost, 'a planned handover reads nothing twice');
}

{
  // One consumer alone cannot keep up. No consumer at all: no reader, and restarting recovers.
  let w = run(world(1), 3000);
  for (const id of [1, 2]) w = act(w, { type: 'crash', id });
  w = run(w, w.t + 8000, check);
  const a = totalLag(w);
  w = run(w, w.t + 8000, check);
  assert.ok(totalLag(w) > a, 'one consumer alone falls behind');
  w = act(w, { type: 'crash', id: 0 });
  w = run(w, w.t + 8000, check);
  assert.ok(w.parts.every((p) => stalled(w, p) && p.owner === null));
  for (const id of [0, 1, 2]) w = act(w, { type: 'restart', id });
  w = run(w, w.t + 40_000, check);
  assert.ok(w.parts.every((p) => lag(p) <= 3), 'recovers');
}

{
  // A burst builds lag and it drains.
  let w = act(freeWorld(), { type: 'burst' });
  w = run(w, w.t + 3000, check);
  const peak = totalLag(w);
  console.log('burst lag', peak);
  assert.ok(peak > 16, `peak ${peak}`);
  w = run(w, w.t + 10_000, check);
  assert.ok(totalLag(w) <= 4, `drained: ${totalLag(w)}`);
}

{
  // Frame independence, including crash, restart and burst.
  const script = [[1000, { type: 'burst' }], [4000, { type: 'crash', id: 1 }], [10_000, { type: 'restart', id: 1 }], [10_200, { type: 'crash', id: 0 }]];
  const play = (dt) => {
    let w = world(7);
    for (const [at, a] of [...script, [20_000, null]]) {
      while (w.t < at) w = run(w, Math.min(at, w.t + dt));
      if (a) w = act(w, a);
    }
    return w;
  };
  const one = play(1e9);
  assert.deepEqual(play(1), one);
  assert.deepEqual(play(16.7), one);
  console.log('frame independent');
}

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = w;
    console.log('  >', beat.watch(start).length, beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = act(w, a);
    w = run(w, w.t + BEAT_LIMIT_MS, (x) => beat.done(x, start));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    const saw = beat.saw(w, start);
    console.log(`  < [${Math.round(w.t - start.t)} ms]`, saw.length, saw);
    assert.ok(saw.length <= 330 && beat.watch(start).length <= 330);
    const at = SCENES.indexOf(scene) * 10 + scene.beats.indexOf(beat);
    if (at === 11) {
      const moved = w.parts.filter((p) => moving(start).length === 0 && start.parts[p.id].owner === 2);
      assert.equal(moved.length, 2);
      assert.ok(moving(w).length === 0 && w.parts.every((p) => p.readyAt <= w.t), 'ends with every new owner ready');
      assert.equal(w.t, Math.max(...moved.map((p) => p.readyAt)), 'and ends at that moment');
      for (const p of moved) {
        assert.equal(p.pos, p.committed, 'position is at the bookmark');
        assert.ok(w.t - p.movedAt >= JUMP_MS, 'the way back is drawn to its end');
      }
    }
    if (at === 12) assert.ok(totalLag(start) > totalLag(w) && saw.includes(`from ${totalLag(start)} to ${totalLag(w)}`));
  }
}
{
  // describe() in the states where it could be wrong.
  const after = (w, ms, ...acts) => run(acts.reduce(act, w), w.t + ms, check);
  const crash = (id) => ({ type: 'crash', id });
  const restart = (id) => ({ type: 'restart', id });
  const free = freeWorld();
  const allSilent = describe(after(free, 100, crash(0), crash(1), crash(2)));
  assert.match(allSilent, /not noticed yet/);
  assert.doesNotMatch(allSilent, /Restart a|Restart C/);
  const allOut = after(free, 8000, crash(0), crash(1), crash(2));
  assert.match(describe(allOut), /Restart C1, C2 and C3\./);
  const allMoving = after(allOut, 10, restart(0));
  assert.equal(moving(allMoving).length, PARTITIONS);
  assert.doesNotMatch(describe(allMoving), /other partitions/);
  assert.match(describe(after(free, 100, crash(0), crash(1))), /C1 and C2 are silent.*members\. Their/);
  assert.match(describe(after(free, 100, crash(0))), /C1 is silent.*a member\. Its/);
  let one = after(free, 8000, crash(0), crash(1));
  // It is the consumer count that decides, not the lag of the moment.
  const noLag = { ...one, parts: one.parts.map((p) => ({ ...p, pos: endOf(p) })) };
  assert.match(describe(noLag), /One consumer cannot keep up/);
  for (let i = 0; i < 100; i++) {
    one = run(one, one.t + 100, check);
    assert.match(describe(one), /One consumer cannot keep up/);
  }
}
console.log('\nfree:', describe(freeWorld()));
console.log('all passed');
