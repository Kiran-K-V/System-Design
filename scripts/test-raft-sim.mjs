// Run: node scripts/test-raft-sim.mjs
import assert from 'node:assert/strict';
import { act, calm, leaders, newCluster, run, SERVERS } from '../src/components/anim/lessons/raftSim.ts';
import { BEAT_LIMIT_MS, SCENES } from '../src/components/anim/lessons/raftScenes.ts';

const same = (a, b) => a.term === b.term && a.value === b.value;

function safetyMonitor() {
  const leaderOf = new Map();
  const committed = [];
  return (c) => {
    for (const s of c.servers) {
      if (s.role === 'leader') {
        assert.equal(leaderOf.get(s.term) ?? s.id, s.id, `two leaders in term ${s.term}`);
        leaderOf.set(s.term, s.id);
      }
      s.log.slice(0, s.commit).forEach((e, i) => {
        committed[i] ??= e;
        if (!same(e, committed[i])) assert.fail(`committed entry ${i + 1} changed`);
      });
      for (const o of c.servers.slice(s.id + 1)) {
        let shared = false;
        for (let i = Math.min(s.log.length, o.log.length) - 1; i >= 0; i--) {
          shared ||= s.log[i].term === o.log[i].term;
          if (shared && !same(s.log[i], o.log[i])) assert.fail('logs that share an entry differ before it');
        }
      }
    }
    return false;
  };
}

let commits = 0;
for (let seed = 1; seed <= 300; seed++) {
  let c = newCluster(seed);
  let x = seed * 7919;
  const pick = (n) => (x = (x * 48271) % 2147483647) % n;
  const watch = safetyMonitor();
  for (let k = 0; k < 60; k++) {
    c = run(c, c.t + 5 + pick(250), watch);
    const s = c.servers[pick(SERVERS)];
    const roll = pick(10);
    if (roll < 5) for (const l of leaders(c)) c = act(c, { type: 'write', id: l.id });
    else if (roll < 7) c = act(c, { type: s.up ? 'crash' : 'restart', id: s.id });
    else if (roll < 9) c = act(c, { type: s.cutOff ? 'rejoin' : 'cut', id: s.id });
    else c = act(c, { type: 'heal' });
  }
  c = act(c, { type: 'heal' });
  for (const s of c.servers) if (!s.up) c = act(c, { type: 'restart', id: s.id });
  c = run(c, c.t + 5000, watch);
  assert.equal(leaders(c).length, 1, `seed ${seed}: one leader after healing`);
  c = run(act(c, { type: 'write', id: leaders(c)[0].id }), c.t + 1000, watch);
  assert.ok(calm(run(c, c.t + 2000, calm)), `seed ${seed}: logs agree after healing`);
  commits += leaders(c)[0]?.commit ?? 0;
}
assert.ok(commits > 300, 'the chaos runs commit real work');
console.log(`ok  300 chaos runs, ${commits} entries committed, no safety rule broken`);

{
  let c = run(newCluster(4), 1000, (x) => calm(x) && x.messages.length === 0);
  const old = leaders(c)[0].id;
  c = run(act(c, { type: 'write', id: old }), c.t + 1000, (x) => x.servers.every((s) => s.log.length === 1));
  assert.equal(c.servers[old].commit, 0, 'copied everywhere, not yet committed');
  for (const id of c.servers.map((s) => s.id)) if (id !== old) c = act(c, { type: 'cut', id });
  c = act(c, { type: 'crash', id: old });
  c = run(c, c.t + 1000, (x) => leaders(x).length === 1);
  c = run(c, c.t + 200);
  assert.equal(leaders(c)[0].commit, 0, 'an older entry is not committed by counting copies');
  c = run(act(c, { type: 'write', id: leaders(c)[0].id }), c.t + 200);
  assert.equal(leaders(c)[0].commit, 2, 'a write in the new term commits both');
  console.log('ok  an entry from an older term commits only with a new write');
}

for (const scene of SCENES) {
  let c = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = c;
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) c = act(c, a);
    c = run(c, start.t + BEAT_LIMIT_MS, (x) => beat.done(x, start));
    assert.ok(beat.done(c, start), `${scene.id}: beat did not finish`);
    console.log(`  < [${Math.round(c.t - start.t)} ms]`, beat.saw(c, start));
  }
}
