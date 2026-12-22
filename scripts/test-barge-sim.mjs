// Run: node scripts/test-barge-sim.mjs
import assert from 'node:assert/strict';
import { act, call, DETECT_MS, HISTORY, nextEventAt, run, stored, WINDOW_MS, WORDS_MS } from '../src/components/anim/lessons/bargeSim.ts';
import { BEAT_LIMIT_MS, describe, freeWorld, SCENES } from '../src/components/anim/lessons/bargeScenes.ts';

const KINDS = ['interrupt', 'cough', 'mmhm'];
const agents = (w) => w.history.filter((e) => e.who === 'agent');

/** What must hold at every event. `seen` follows each reply word across the whole run. */
function watcher() {
  const played = new Map(); // reply id -> Set of word places that finished
  const dropped = new Set(); // "reply:i"
  return (w) => {
    for (const f of w.fallen) dropped.add(`${f.reply}:${f.i}`);
    for (const p of w.past) {
      assert.ok(!dropped.has(`${p.reply}:${p.i}`) || p.cut, 'a dropped word is never played');
      if (p.cut) continue;
      assert.ok(Math.abs(p.to - p.from - p.ms) < 1e-6, 'a played word played to its end');
      if (!played.has(p.reply)) played.set(p.reply, new Map());
      const words = played.get(p.reply);
      assert.ok(!words.has(p.i) || words.get(p.i) === p.id, 'no word plays twice');
      words.set(p.i, p.id);
    }
    for (const q of w.queue) assert.ok(!dropped.has(`${w.reply.id}:${q.i}`), 'a dropped word never comes back');
    for (const e of agents(w)) {
      const places = [...(played.get(e.id)?.keys() ?? [])];
      // A watcher may start in the middle of a call, when the first words have left the screen.
      const from = places[0] ?? e.heard;
      assert.deepEqual(places, places.map((_, i) => from + i), 'words play in order with none skipped');
      assert.equal(e.heard, from + places.length, 'heard = words that finished playing');
      if (w.rules === 'bargeIn') assert.equal(stored(e, w.rules), e.words.slice(0, e.heard).join(' '), 'history = words played');
    }
    // Every written word of the running reply is in exactly one place: played or queued.
    if (w.reply && w.reply.written) {
      const e = agents(w).find((x) => x.id === w.reply.id);
      if (e) assert.equal(e.heard + w.queue.length, w.reply.written, 'nothing lost or counted twice');
    }
    assert.equal(w.phase === 'paused', w.pause !== null);
    assert.equal(w.phase === 'listening', w.reply === null);
    assert.ok(w.phase === 'speaking' ? w.playing !== null : w.playing === null, 'audio plays only while speaking');
    assert.ok(w.history.length <= HISTORY && w.past.length < 40 && w.caller.length < 20 && w.fallen.length < 60 && w.queue.length < 40, 'state is bounded');
    assert.ok(describe(w).length > 20);
    return false;
  };
}
const go = (w, ms, check) => run(w, w.t + ms, check);
const until = (w, cond, check) => {
  const out = run(w, w.t + 20_000, (x) => (check?.(x), cond(x)));
  assert.ok(cond(out), 'state reached');
  return out;
};

// The full table: every action in every state.
const STATES = {
  listening: (w) => w.phase === 'listening' && !w.live,
  'listening, caller talks': (w) => w.phase === 'listening' && w.live?.kind === 'speech',
  thinking: (w) => w.phase === 'thinking',
  speaking: (w) => w.phase === 'speaking' && !w.live && agents(w).at(-1).heard >= 3,
  'last word': (w) => w.phase === 'speaking' && w.reply.written === w.reply.words.length && w.queue.length === 1,
  paused: (w) => w.phase === 'paused',
};
const reach = (name, check) => {
  let w = freeWorld();
  if (name === 'thinking') return w;
  if (name === 'listening') return until(w, (x) => x.phase === 'listening' && !x.live && x.t > 1000, check);
  if (name === 'listening, caller talks') return until(until(w, STATES.listening, check), STATES[name], check);
  if (name === 'paused') return until(act(until(w, STATES.speaking, check), { type: 'cough' }), STATES.paused, check);
  return until(w, STATES[name], check);
};
for (const name of Object.keys(STATES)) {
  for (const kind of KINDS) {
    for (const delay of [0, 100, 300, 600]) {
      const check = watcher();
      let w = reach(name, check);
      w = act(w, { type: kind });
      w = go(w, delay, check);
      for (const second of KINDS) {
        const c2 = watcher();
        let x = go(act(w, { type: second }), 25_000, c2);
        assert.ok(x.t > w.t && (x.history.at(-1).id > w.history.at(-1).id), `${name} + ${kind} + ${second}: the call goes on`);
      }
      w = go(w, 20_000, check);
    }
  }
}
console.log(`table: ${Object.keys(STATES).length} states x ${KINDS.length} actions x 4 delays x ${KINDS.length} second actions ok`);

// The claims of the lesson, one by one.
{
  const speaking = until(freeWorld(), STATES.speaking);
  let w = go(act(speaking, { type: 'interrupt' }), DETECT_MS);
  assert.equal(w.phase, 'paused', 'stop first');
  assert.ok(w.queue.length > 0, 'decide second: the queue is kept');
  const queued = w.queue.length;
  w = until(w, (x) => x.phase !== 'paused');
  assert.equal(w.phase, 'listening');
  assert.equal(w.fallen.length, queued, 'words confirm: the whole queue is dropped');

  w = go(act(speaking, { type: 'cough' }), DETECT_MS);
  assert.equal(w.phase, 'paused');
  const [head] = w.queue;
  w = go(w, WINDOW_MS);
  assert.equal(w.phase, 'speaking', 'a cough resumes');
  assert.equal(w.queue[0].id, head.id, 'from the cut word');
  assert.equal(w.fallen.length, 0);

  let seenPause = false;
  go(act(speaking, { type: 'mmhm' }), 1500, (x) => ((seenPause ||= x.phase === 'paused'), false));
  assert.ok(!seenPause, 'a backchannel does not pause');
}

// "At any moment": words start on the press, even in the middle of a cough. A second sentence waits its turn.
{
  const speaking = until(freeWorld(), STATES.speaking);
  for (const kind of ['cough', 'mmhm']) {
    for (const ms of [0, 100, 340]) {
      const w = act(go(act(speaking, { type: kind }), ms), { type: 'interrupt' });
      assert.equal(w.live.kind, 'speech', `words cut a ${kind} short`);
      assert.equal(w.caller.at(-1).from, w.t);
      assert.ok(w.caller.at(-2).to <= w.t, 'one voice at a time');
      assert.ok(until(w, (x) => x.fallen.length > 0).t - w.t <= WORDS_MS, 'and cancel the reply on time');
      assert.ok(run(w, w.t + WORDS_MS, (x) => w.phase === 'paused' && x.phase === 'speaking').phase === 'listening', 'a pause holds until the words arrive');
    }
  }
  const w = act(go(act(speaking, { type: 'interrupt' }), 300), { type: 'interrupt' });
  assert.equal(w.next.kind, 'speech');
}

// Random presses for long calls: invariants, split runs, no mutation, bounded state.
let rng = 7;
const random = () => ((rng = (Math.imul(rng, 48271) >>> 0) % 2147483647) % 10_000) / 10_000;
for (let seed = 1; seed <= 40; seed++) {
  rng = seed * 977;
  const check = watcher();
  let w = freeWorld();
  while (w.t < (seed <= 4 ? 600_000 : 60_000)) {
    if (random() < 0.4) w = act(w, { type: KINDS[Math.floor(random() * 3)] });
    const span = random() * (random() < 0.5 ? 500 : 3000);
    const frozen = JSON.stringify(w);
    const whole = run(w, w.t + span);
    assert.deepEqual(run(run(w, w.t + span * random()), w.t + span), whole, 'run split equals run whole');
    act(w, { type: 'interrupt' });
    nextEventAt(w);
    assert.equal(JSON.stringify(w), frozen, 'input not mutated');
    const next = run(w, w.t + span, check);
    assert.deepEqual(next, whole);
    w = next;
    assert.ok(Number.isFinite(nextEventAt(w)), 'free play never stops');
  }
  assert.ok(JSON.stringify(w).length < 12_000);
}
console.log('random: 40 calls, up to 10 simulated minutes: invariants, split runs, no mutation ok');

// Stepping with "Next event" reaches every state without the clock.
{
  let w = freeWorld();
  for (let i = 0; i < 60; i++) {
    const t = nextEventAt(w);
    assert.ok(t > w.t - 1e-9);
    w = run(w, t);
  }
}

assert.equal(run(call('naive'), 9000).history.length, 2);
for (const scene of SCENES) {
  let w = scene.setup();
  const check = watcher();
  if (scene.id !== 'naive') w = run(call('bargeIn'), w.t, check);
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = w;
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = act(w, a);
    w = run(w, start.t + BEAT_LIMIT_MS, (x) => (check(x), beat.done(x, start)));
    assert.ok(beat.done(w, start), `${scene.id}: beat did not finish`);
    console.log(`  < [${Math.round(w.t - start.t)} ms]`, beat.saw(w, start));
  }
}
