// Run: node scripts/test-failover-sim.mjs
import assert from 'node:assert/strict';
import { act, HISTORY, nextEventAt, PAUSE_MS, run, STAGES, start, THRESHOLD } from '../src/components/anim/lessons/failoverSim.ts';
import { BEAT_LIMIT_MS, describe, freeWorld, SCENES, SEED, warm } from '../src/components/anim/lessons/failoverScenes.ts';

const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
const main = (type) => ({ type, who: 'main' });
const backup = (type) => ({ type, who: 'backup' });

/** Checks that hold after every single event. */
function watch() {
  let prev = null;
  return (w) => {
    const { totals: t, sw } = w;
    assert.equal(t.born, t.main + t.backup + t.none + w.calls.length, 'every call ends exactly once');
    assert.ok(w.calls.filter((c) => c.probe && c.to === 'main' && c.phase !== 'reply').length <= 1, 'one probe at a time');
    assert.ok(sw.failures <= THRESHOLD);
    if (prev && ['open', 'half-open'].includes(prev.sw.state) && ['open', 'half-open'].includes(sw.state)) assert.equal(t.sentMain, prev.totals.sentMain, 'no user call reaches the main provider while the switch is open');
    if (prev && prev.sw.state === 'open' && sw.state === 'open') assert.equal(t.probes, prev.totals.probes, 'no probe during the pause');
    prev = structuredClone({ sw, totals: t });
    return false;
  };
}
const go = (w, ms, check = watch()) => run(w, w.t + ms, check);
const until = (w, pred, ms = 30_000) => {
  const check = watch();
  const out = run(w, w.t + ms, (x) => (check(x), pred(x)));
  assert.ok(pred(out), 'condition not reached');
  return out;
};

for (const seed of seeds) {
  // Opens after THRESHOLD failures in a row; late failures do not disturb the open state.
  let w = until(act(warm(seed), main('break')), (x) => x.sw.state === 'open');
  assert.equal(w.totals.wasted, THRESHOLD);
  assert.ok(w.calls.some((c) => c.to === 'main'), 'some calls are still on the way to the broken provider');
  const { since, epoch } = w.sw;
  w = until(w, (x) => x.calls.every((c) => c.to !== 'main'));
  assert.ok(w.totals.wasted > THRESHOLD);
  assert.deepEqual([w.sw.state, w.sw.since, w.sw.epoch, w.totals.opened], ['open', since, epoch, 1], 'late failures are ignored');
  // A failed probe starts the pause again.
  w = until(w, (x) => x.totals.probeFail === 1);
  assert.equal(w.sw.state, 'open');
  assert.ok(w.sw.since > since + PAUSE_MS);
  // Ramp: the share in each stage is close to the stage, and no call fails.
  w = until(act(w, main('heal')), (x) => x.sw.state === 'ramp');
  w = until(w, (x) => x.sw.state === 'closed');
  assert.equal(w.ramped.length, STAGES.length);
  for (const [i, r] of w.ramped.entries()) {
    assert.ok(r.sent >= STAGES[i].size);
    assert.ok(Math.abs(r.toMain - (r.sent * STAGES[i].pct) / 100) <= 1, `share ${r.toMain}/${r.sent} at ${r.pct}%`);
  }
  assert.equal(w.totals.none, 0, 'no user was left without an answer');
  w = go(w, 5000);
  assert.ok(w.history.slice(-5).every((d) => d.answer === 'main' && !d.retried));

  // A failure during the ramp opens the switch at once.
  let r = until(act(until(act(warm(seed), main('break')), (x) => x.sw.state === 'open'), main('heal')), (x) => x.sw.state === 'ramp' && x.sw.stage === 1);
  const opened = r.totals.opened;
  r = until(act(r, main('break')), (x) => x.sw.state !== 'ramp');
  assert.deepEqual([r.sw.state, r.totals.opened], ['open', opened + 1]);
  assert.equal(r.sw.failures, 0, 'one failure was enough');

  // Cold backup: the sudden jump gets some 429s, then the limit rises.
  let c = go(act(warm(seed, { limit: true }), main('break')), 9000);
  assert.ok(c.totals.limited >= 1 && c.totals.none >= 1, `cold backup refused ${c.totals.limited}`);
  const refused = c.totals.limited;
  c = go(c, 12_000);
  assert.equal(c.totals.limited, refused, 'no more 429 once it has traffic');

  // The return in stages stays under the limit.
  c = until(act(c, main('heal')), (x) => x.totals.probeOk === 1);
  const before = c.totals;
  c = go(c, 20_000);
  assert.deepEqual([c.sw.state, c.totals.limited, c.totals.opened], ['closed', before.limited, before.opened]);

  // Without the limit, nothing but a broken provider fails.
  assert.equal(go(warm(seed), 60_000).totals.wasted, 0);

  // Both down: everyone gets a degraded answer.
  let d = go(act(act(warm(seed), main('break')), backup('break')), 15_000);
  const none = d.totals.none;
  d = go(d, 4000);
  assert.ok(d.totals.none >= none + 8 && d.history.slice(-5).every((x) => x.answer === 'none'));
  // Backup broken alone: nobody notices.
  assert.equal(go(act(warm(seed), backup('break')), 20_000).totals.none, 0);
}

// The counter goes back to 0 on a success.
{
  // Only one call is caught by the outage.
  let w = until(act(warm(1), main('break')), (x) => x.calls.some((c) => c.result === 'error'));
  w = until(act(w, main('heal')), (x) => x.sw.failures === 1);
  w = go(w, 6000);
  assert.deepEqual([w.sw.failures, w.sw.state, w.totals.opened, w.totals.wasted], [0, 'closed', 0, 1]);
}

// Random action orders: invariants, determinism, split runs, no input mutation, bounded state.
for (const seed of seeds) {
  let w = freeWorld();
  let pick = seed * 2654435761;
  const next = (n) => (pick = (Math.imul(pick ^ (pick >>> 13), 1540483477) + 1) >>> 0) % n;
  const check = watch();
  for (let i = 0; i < 120; i++) {
    const a = [main('break'), main('heal'), main('heal'), backup('break'), backup('heal'), backup('heal')][next(6)];
    const frozen = JSON.stringify(w);
    const acted = act(w, a);
    const end = acted.t + 200 + next(9000);
    const whole = run(acted, end);
    const mid = acted.t + next(end - acted.t);
    assert.deepEqual(run(run(acted, mid), end), whole, 'run split equals run whole');
    assert.equal(JSON.stringify(w), frozen, 'input not mutated');
    w = run(acted, end, check);
    assert.deepEqual(w, whole);
    assert.ok(w.calls.length < 24 && w.history.length <= HISTORY && w.ramped.length <= STAGES.length, 'state stays bounded');
    assert.ok(describe(w).length > 20);
    assert.ok(nextEventAt(w) > w.t);
  }
  assert.ok(w.t > 600_000 / 2);
}

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const from = w;
    console.log('  >', beat.watch(from));
    for (const a of beat.act?.(from) ?? []) w = act(w, a);
    w = run(w, from.t + BEAT_LIMIT_MS, (x) => beat.done(x, from));
    assert.ok(beat.done(w, from), `${scene.id}: beat did not finish`);
    console.log(`  < [${Math.round(w.t - from.t)} ms]`, beat.saw(w, from));
  }
}
console.log('\nall failover checks passed');
