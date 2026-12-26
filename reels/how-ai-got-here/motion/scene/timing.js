// The only clock: every time is derived from lines.json by line id. No typed seconds for scene boundaries.
export function makeTiming(data, DUR) {
  const L = Object.fromEntries(data.map((l) => [l.id, l]));
  // time of a spoken word (nth match), from the measured word starts in lines.json
  const W = (id, word, nth = 0) => { const l = L[id]; let i = -1; for (let n = 0; n <= nth; n++) { i = l.tts.indexOf(word, i + 1); if (i < 0) throw new Error(`word ${word} not in ${id}`); } return l.words.findLast((w) => w[0] <= i)[1]; };
  const S = (id) => L[id].start, E = (id) => L[id].end;
  const K = {
    // beat 1
    count200: W('l01', 'hundred'), l2: S('l02'), collide: W('l02', 'fight'), knot: W('l02', 'other'),
    flip: S('l03') + 0.15, harden: W('l03', 'nineteen'), tug: W('l03b', 'held'), jam: W('l03b', 'bottleneck'),
    // beat 2
    b2: S('l04') - 0.1, rules: W('l04', 'rules'), newRule: W('l05', 'New rule'), that: W('l05', 'new rules'), crack: W('l05', 'breaking'),
    l6: S('l06'), sway: W('l06', 'tangle'), fund: W('l06', 'funding'), crash: W('l06', 'collapsed'),
    frost1: W('l07', 'Twice'), frost2: W('l07', 'Twice') + 0.5, winter: W('l07', 'AI'),
    // beat 3
    b3: S('l08') - 0.1, examples: W('l08', 'examples'), dict: S('l09'), bounce: W('l09', 'definition'),
    pour: S('l10'), tap1: W('l10', 'Dog'), tap2: W('l10', 'dog'), tap3: W('l10', 'dog', 1),
    l11: S('l11'), label: W('l11', 'label'), data: W('l11', 'data'),
    // beat 4
    b4: S('l12') - 0.1, nodes: S('l12') + 0.65, net: W('l12', 'neural'), trophy: W('l12', 'image'), sweep: W('l12', 'won'),
    sums: W('l13', 'mountain'), gpu: W('l13', 'GPUs'), lanes: W('l13', 'took'),
    y2017: S('l14'), transformer: W('l14', 'Transformer'), lift: W('l14', 'every word'), threads: W('l14', 'looks'), look: W('l14', 'other'),
    split: W('l15', 'work'), shoot: W('l15', 'spread'), swell: W('l15', 'got'), compute: W('l15', 'compute'),
    // beat 5
    b5: S('l16') - 0.1, chatgpt: W('l16', 'ChatGPT'), typing: W('l16', 'just'),
    knock: W('l17', 'knows'), slot: W('l17', 'about'), unknown: W('l17', 'orders'),
    sheet: S('l18'), slide: W('l18', 'into'), lit: W('l18', 'context'),
    // beat 6
    b6: S('l19') - 0.1, arm: W('l19', 'agents'), grab: W('l19', 'just'), stamp: W('l19', 'act'),
    chain: S('l20'), red: W('l20', 'chances'), snag: W('l20', 'wrong'),
    irreversible: W('l21', 'undone'), evals: W('l21', 'evals'), rails: W('l21', 'guardrails'), human: W('l21', 'human'), pass: W('l21', 'check') + 0.25,
    // beat 7
    b7: S('l22') - 0.1, ring: ['Rules', 'Data', 'Compute', 'Context', 'Reliability'].map((w) => W('l22', w)),
    moved: W('l22', 'bottleneck'), l23: S('l23'), collapse: W('l23', 'Find'), lock: W('l23', 'bottleneck'), design: W('l23', 'design'), loop: E('l23') + 0.1,
    end: DUR,
  };
  return { L, W, S, E, K, DUR, lines: data };
}

export function makeCues({ K }) {
  const c = [];
  const add = (t, type, strength = 0.6) => c.push({ t: +t.toFixed(3), type, strength });
  add(0.05, 'paper', 0.7); add(K.count200, 'tick', 0.8); add(K.l2, 'whoosh', 0.6); add(K.collide, 'hit', 0.9); add(K.knot, 'paper', 0.7);
  add(K.flip, 'whoosh', 0.5); add(K.harden, 'hit', 0.7); add(K.tug, 'paper', 0.6); add(K.jam, 'hit', 1);
  add(K.b2, 'whoosh', 0.6); [0, 1, 2, 3].forEach((i) => add(K.b2 + 0.45 + i * ((K.rules - K.b2 - 0.45) / 3), 'pop', 0.5)); add(K.rules, 'chime', 0.5);
  add(K.newRule, 'hit', 0.6); add(K.that, 'hit', 0.7); add(K.crack, 'shatter', 0.7);
  add(K.sway, 'riser', 0.6); add(K.fund, 'hit', 0.9); add(K.crash, 'shatter', 0.7);
  add(K.frost1, 'frost', 0.7); add(K.frost2, 'frost', 0.9); add(K.winter, 'chime', 0.5);
  add(K.b3, 'shatter', 1); add(K.examples, 'whoosh', 0.6); add(K.dict, 'paper', 0.5); add(K.bounce, 'glass', 0.9);
  [K.tap1, K.tap2, K.tap3].forEach((t) => add(t, 'tick', 0.7)); add(K.label, 'paper', 0.6); add(K.data, 'hit', 0.9);
  add(K.b4, 'whoosh', 0.8); add(K.nodes, 'chime', 0.5); add(K.trophy, 'riser', 0.5); add(K.sweep, 'whoosh', 0.9);
  add(K.sums, 'tick', 0.6); add(K.gpu, 'hit', 1); add(K.lanes, 'whoosh', 0.7);
  add(K.y2017, 'pop', 0.6); add(K.transformer, 'hit', 0.7); add(K.lift, 'whoosh', 0.7); add(K.threads, 'chime', 0.7);
  add(K.split, 'pop', 0.8); add(K.shoot, 'whoosh', 0.7); add(K.swell, 'riser', 0.7); add(K.compute, 'hit', 0.9);
  add(K.b5, 'whoosh', 0.6); add(K.chatgpt, 'pop', 0.6); add(K.typing, 'tick', 0.6);
  [0, 0.32, 0.64].forEach((d) => add(K.knock + d + 0.16, 'glass', 0.8)); add(K.slot, 'pop', 0.5); add(K.unknown, 'pop', 0.6);
  add(K.sheet, 'paper', 0.7); add(K.slide, 'whoosh', 0.6); add(K.lit, 'chime', 0.9);
  add(K.arm, 'whoosh', 0.6); add(K.grab, 'tick', 0.7); add(K.stamp, 'hit', 0.9);
  add(K.chain, 'whoosh', 0.6); add(K.red, 'tick', 0.8); add(K.snag, 'hit', 0.7);
  add(K.irreversible, 'shatter', 0.9); add(K.evals, 'hit', 0.6); add(K.rails, 'glass', 0.6); add(K.human, 'hit', 0.9); add(K.pass, 'chime', 0.7);
  add(K.b7, 'whoosh', 0.7); K.ring.forEach((t, i) => add(t, 'pop', 0.6 + i * 0.08)); add(K.moved, 'riser', 0.5);
  add(K.collapse, 'whoosh', 0.9); add(K.lock, 'hit', 1); add(K.design, 'chime', 0.6); add(K.loop, 'paper', 0.6);
  return c.sort((a, b) => a.t - b.t);
}
