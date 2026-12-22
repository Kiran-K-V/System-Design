// Run: node scripts/test-prefix-sim.mjs
import assert from 'node:assert/strict';
import * as S from '../src/components/anim/lessons/prefixSim.ts';
import { BEAT_LIMIT_MS, count, describe, freeWorld, SCENES } from '../src/components/anim/lessons/prefixScenes.ts';

const idle = (w) => !w.run && !w.queue.length;
const wordsOf = (w, id) => S.pathTo(w.tree, id).flatMap((n) => n.cells.map((c) => c.word));
let evictions = 0;
const extent = { wide: [Infinity, 0, 0], narrow: [Infinity, 0, 0] };

function invariants(w, prev) {
  const used = S.usedCells(w.tree);
  assert.ok(used <= w.capacity, 'never above capacity');
  const ids = new Set(w.tree.map((n) => n.id));
  for (const n of w.tree) {
    assert.ok(n.cells.length > 0 && (n.parent === 0 || ids.has(n.parent)), 'no empty node, no orphan');
    const kids = S.childrenOf(w.tree, n.id).map((c) => c.cells[0].word);
    assert.equal(new Set(kids).size, kids.length, 'tokens stored once: siblings start differently');
  }
  const roots = S.childrenOf(w.tree, 0).map((c) => c.cells[0].word);
  assert.equal(new Set(roots).size, roots.length);
  if (w.run) {
    const { marks, cells, request, phase } = w.run;
    for (const id of cells) assert.ok(w.tree.some((n) => n.cells.some((c) => c.id === id)) || !w.keep, 'a cell of the running request is never removed');
    if (phase.kind === 'compute' && marks.length < request.prompt - 1) assert.ok(!phase.stored, 'never computes a stored token before the last one');
    assert.ok(marks.length < request.words.length && marks.length === cells.length);
    assert.ok(/^(reused,)*(computed,)*(answer,)*$/.test(marks.map((m) => `${m},`).join('')), 'reused, then computed, then the answer');
  }
  for (const d of w.history) assert.equal(count(d, 'reused') + count(d, 'computed'), d.request.prompt, 'reused + computed = prompt');
  // Eviction: the removed node was the least recently used leaf that nothing read.
  if (prev?.run?.phase.kind === 'evict' && w.t >= prev.run.at) {
    evictions++;
    const out = prev.tree.find((n) => n.id === prev.run.phase.node);
    assert.ok(!w.tree.some((n) => n.id === out.id), 'it is gone');
    assert.equal(S.usedCells(prev.tree), prev.capacity, 'only a full memory removes');
    const isLeaf = (n) => !prev.tree.some((c) => c.parent === n.id);
    const own = new Set(S.pathTo(prev.tree, prev.run.node).map((n) => n.id));
    assert.ok(isLeaf(out) && !own.has(out.id), 'only a leaf goes, never the branch of the running request');
    for (const n of prev.tree) if (!own.has(n.id) && isLeaf(n)) assert.ok(out.used <= n.used, 'least recently used');
  }
  for (const [key, g] of [['wide', S.WIDE], ['narrow', S.NARROW]]) {
    const l = S.layout(w.tree, g);
    const e = extent[key];
    for (const b of l.boxes) {
      e[0] = Math.min(e[0], b.y - S.BOX_H / 2 - g.top);
      e[1] = Math.max(e[1], b.y - S.BOX_H / 2 + b.h - g.top - g.height);
      e[2] = Math.max(e[2], b.x + b.w - g.width);
      for (const o of l.boxes) if (o !== b) assert.ok(b.x + b.w <= o.x || o.x + o.w <= b.x || b.y + b.h <= o.y || o.y + o.h <= b.y, `${key}: boxes do not overlap`);
    }
    for (const t of l.tags.values()) {
      e[1] = Math.max(e[1], t.y + 8 - g.top - g.height);
      e[2] = Math.max(e[2], t.x + 46 - g.width);
    }
  }
}

/** Runs event by event and checks each state. Also checks longest prefix match when a request starts to compute. */
function drive(w, until) {
  for (;;) {
    const at = S.nextEventAt(w);
    if (at > until || at === Infinity) return Number.isFinite(until) ? S.run(w, until) : w;
    const next = S.run(w, at, () => true);
    invariants(next, w);
    w = next;
  }
}

/** The longest prefix of `words` that the tree holds, but never the whole request. */
const longest = (w, words) =>
  Math.min(words.length - 1, Math.max(0, ...w.tree.map((n) => {
    const path = wordsOf(w, n.id);
    let k = 0;
    while (k < path.length && path[k] === words[k]) k++;
    return k;
  })));

const ask = (question) => ({ type: 'ask', question });
{
  // Longest prefix match, and the last prompt token is always computed.
  let w = S.emptyWorld();
  for (const a of [ask(S.ROME), ask(S.HOTEL), ask(S.OSLO), ask(S.OSLO), { type: 'turn' }, { type: 'turn' }]) {
    const before = S.usedCells(w.tree);
    const next = S.act(w, a);
    const { words, prompt } = next.run.request;
    const want = longest(w, words.slice(0, prompt));
    w = drive(next, Infinity);
    const d = w.history.at(-1);
    assert.equal(count(d, 'reused'), want, `longest prefix for ${words.join(' ')}`);
    assert.ok(count(d, 'computed') >= 1);
    console.log(`${words.join(' ').padEnd(50)} reused ${want} computed ${count(d, 'computed')} new cells ${S.usedCells(w.tree) - before}`);
    w = S.run(w, w.t + 1000);
  }
}
{
  // The tail of a branch that was cut did not match, so it keeps its old age.
  let w = S.emptyWorld();
  for (const q of [S.ROME, S.HOTEL, S.OSLO]) w = S.run(S.act(w, ask(q)), w.t + 20_000);
  const leaf = S.victim(w);
  assert.deepEqual(leaf.cells.map((c) => c.word), ['Rome', 'OK'], 'Rome is older than hotel after the Oslo request');
}
{
  // Free play: at most three questions fill the memory and remove a branch.
  let w = freeWorld();
  let presses = 0;
  while (!w.removed.length) {
    w = S.run(S.act(w, { type: 'ask' }), w.t + 20_000);
    assert.ok(++presses <= 3);
  }
  console.log(`free play removes a branch after ${presses} questions`);
}

const rng = (seed) => () => ((seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647);
/** Free play starts fresh, or takes over at the end of a scene. */
const starts = [freeWorld(), ...SCENES.filter((x) => x.takeOver !== false).map((x) => x.beats.reduce((w, b) => S.run(b.act(w).reduce(S.act, w), Infinity, idle), x.setup()))];
let longRuns = 0;
for (let seed = 1; seed <= 150; seed++) {
  const rand = rng(seed * 7919);
  let w = starts[seed % starts.length];
  const end = w.t + (seed <= 2 ? 600_000 : 120_000);
  while (w.t < end) {
    const type = ['ask', 'turn', 'stamp'][Math.floor(rand() * (seed % 3 === 0 ? 1 : 3))];
    if (!w.run && w.queue.length === 0) {
      const begun = S.act(w, { type, place: 'first' });
      if (begun.run) {
        const { words, prompt } = begun.run.request;
        const want = longest(w, words.slice(0, prompt));
        const next = drive(begun, Infinity);
        // Eviction can only come after the walk, so the match is the one the tree had at the start.
        assert.equal(count(next.history.at(-1), 'reused'), want, 'longest prefix in free play');
        w = next;
        continue;
      }
    }
    w = drive(S.act(w, { type, place: 'first' }), w.t + Math.floor(rand() * 2500));
    assert.ok(typeof describe(w) === 'string' && describe(w).length > 20);
    assert.ok(w.history.length <= 2 && w.queue.length <= S.QUEUE_MAX, 'bounded');
  }
  if (seed <= 2) longRuns++;
  w = drive(w, w.t + 120_000);
  assert.ok(idle(w), 'every request ends');
}

{
  // Split run equals whole run, and nothing changes the input.
  let w = S.act(S.act(freeWorld(), { type: 'stamp', place: 'first' }), { type: 'ask' });
  const copy = structuredClone(w);
  for (const [a, b] of [[900, 4000], [2345, 9000], [1, 20000]]) {
    assert.deepEqual(S.run(S.run(w, w.t + a), w.t + b), S.run(w, w.t + b));
  }
  S.act(w, { type: 'turn' });
  S.run(w, w.t + 20000);
  assert.deepEqual(w, copy, 'input not mutated');
}
console.log(`\nfree play: ${evictions} removals checked, ${longRuns} runs of 10 minutes`);
console.log('room left (top, bottom, right):', JSON.stringify(Object.fromEntries(Object.entries(extent).map(([k, e]) => [k, [e[0], -e[1], -e[2]]]))));
assert.ok(evictions > 100);
for (const e of Object.values(extent)) assert.ok(e[0] >= -1 && e[1] <= 1 && e[2] <= 0, 'the tree fits in the drawing');

for (const scene of SCENES) {
  let w = scene.setup();
  console.log(`\n${scene.label}`);
  for (const beat of scene.beats) {
    const start = w;
    console.log('  >', beat.watch(start));
    for (const a of beat.act?.(start) ?? []) w = S.act(w, a);
    invariants(w);
    while (!beat.done(w, start)) {
      const at = S.nextEventAt(w);
      assert.ok(at <= start.t + BEAT_LIMIT_MS, `${scene.id}: beat did not finish in time`);
      const next = S.run(w, at, () => true);
      invariants(next, w);
      w = next;
    }
    console.log(`  < [${Math.round(w.t - start.t)} ms]`, beat.saw(w, start));
  }
}

console.log('\nall checks passed');
