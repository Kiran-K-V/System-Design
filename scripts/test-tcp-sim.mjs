// Run: node scripts/test-tcp-sim.mjs
import assert from 'node:assert/strict';
import { act, FIRST_WINDOW, inFlight, nextEventAt, QUEUE_LIMIT, queued, room, RTT_MS, run, tcp, TRACE_BINS } from '../src/components/anim/lessons/tcpSim.ts';
import { BEAT_LIMIT_MS, describe, SCENES } from '../src/components/anim/lessons/tcpScenes.ts';

const check = (w) => {
  assert.ok(queued(w).length <= QUEUE_LIMIT, 'the queue has a limit');
  assert.ok(w.window >= 1 && w.window < 64 && w.trace.length <= TRACE_BINS, `window ${w.window} fits the chart`);
  const known = new Set([...w.unacked.map((u) => u.segment), ...w.toResend]);
  assert.equal(known.size, inFlight(w) + w.toResend.length, 'a segment is tracked once');
  assert.equal(known.size + w.acked, w.nextSegment, 'no segment is forgotten');
  assert.ok(describe(w).length > 0);
  return false;
};

{
  const doubled = run(tcp(), 1000, (w) => w.window >= FIRST_WINDOW * 2);
  assert.ok(doubled.t >= RTT_MS && doubled.t < RTT_MS * 2, 'slow start doubles in one round of ACKs');
  assert.equal(doubled.drops, 0);
}
{
  const w = run(tcp(), 30_000, check);
  assert.ok(w.cuts > 5 && w.lastCut === 'acks');
  const late = w.trace.map((x) => x.level);
  const [low, high] = [Math.min(...late), Math.max(...late)];
  console.log(`steady state: ${w.cuts} cuts, window ${low} to ${high}, room ${room(w)}, ${w.acked} acked of ${w.sent} sent`);
  assert.ok(high <= room(w) + 3 && low >= room(w) / 2 - 2, 'the window swings around what the path holds');
  assert.ok(w.acked / (30_000 / 4) > 0.85, 'the link stays busy');
}
for (let i = 0; i < 200; i++) {
  const at = 7 + i * 13;
  let w = run(tcp(), at, check);
  w = run(act(w, { type: i % 2 ? 'lose' : 'traffic', on: true }), at + 1500, check);
  w = run(act(w, { type: 'traffic', on: false }), at + 5000, check);
  assert.ok(Number.isFinite(nextEventAt(w)), 'the stream never gets stuck');
  assert.ok(w.acked > (at + 5000) / 20, 'data still flows');
}
{
  const a = run(tcp(), 777);
  let b = tcp();
  for (let t = 1; t <= 777; t++) b = run(b, t);
  assert.deepEqual(a, b, 'the frame rate does not change the result');
}

// Steps event by event to the next cut, and checks the rule for it.
const nextCut = (from, limit) => {
  let w = from;
  for (;;) {
    const before = w;
    w = run(w, limit, () => true);
    if (w.cuts > before.cuts) {
      if (w.lastCut === 'timer') assert.equal(w.window, 1);
      else {
        assert.ok(Math.abs(w.window - before.window / 2) <= 1, 'an ACK cut halves the window');
        assert.ok(before.unacked.some((u) => u.laterAcks === 2), 'the cut comes with the third later ACK');
      }
      return w;
    }
    if (w.t >= limit) return null;
  }
};
const calm = run(tcp(), 20_000, (w) => w.cuts === 1 && !w.toResend.length && w.window >= 24);
{
  assert.equal(nextCut(calm, calm.t + 200), null, 'no cut without a cause');
  const lost = nextCut(act(calm, { type: 'lose' }), calm.t + 300);
  assert.ok(lost && lost.drops === calm.drops + 1, 'one lost segment gives one drop and one cut');
  const full = run(calm, 20_000, (w) => w.window >= room(w) - 2);
  const alone = nextCut(full, full.t + 3000).t - full.t;
  const shared = nextCut(act(full, { type: 'traffic', on: true }), full.t + 3000).t - full.t;
  console.log(`next cut after ${alone} ms alone, ${shared} ms with other traffic`);
  assert.ok(shared < alone / 2, 'other traffic causes the early cut');
  const silent = structuredClone(calm);
  silent.packets = [];
  silent.toResend = [];
  silent.total = silent.nextSegment;
  const timer = nextCut(silent, silent.t + 1000);
  assert.equal(timer?.lastCut, 'timer', 'silence ends in a timeout');
}

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label} (starts at ${Math.round(w.t)} ms)`);
  for (const beat of scene.beats) {
    const start = w;
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = act(w, a);
    w = run(w, start.t + BEAT_LIMIT_MS, (x) => check(x) || beat.done(x, start));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    console.log(`  < [${Math.round(w.t - start.t)} ms, ${w.drops} drops]`, beat.saw(w, start));
  }
}
