// The only clock: every time is derived from lines.json by line id. No typed seconds for scene boundaries.
export function makeTiming(data) {
  const L = Object.fromEntries(data.map((l) => [l.id, l]));
  // time of a spoken word: measured word starts from align.py, interpolated inside a word
  const W = (id, word) => { const l = L[id], i = l.tts.indexOf(word); if (i < 0) throw new Error(`word ${word} not in ${id}`); const n = l.words.findLastIndex((w) => w[0] <= i), [i0, t0] = l.words[n], [i1, t1] = l.words[n + 1] || [l.tts.length, l.end]; return t0 + ((t1 - t0) * (i - i0)) / (i1 - i0); };
  const S = (id) => L[id].start, E = (id) => L[id].end;
  const DUR = 93.0;
  const K = {
    // beat 1
    count200: W('l01', 'വരി'), l2: S('l02'), collide: W('l02', 'അടി'), knot: W('l02', 'യാണോ'),
    flip: S('l03') + 0.15, harden: W('l03', 'എൺപ'), tug: W('l03b', 'AI'), jam: W('l03b', 'bottleneck'),
    // beat 2
    b2: S('l04'), rules: W('l04', 'rules'), newRule: W('l05', 'പുതിയ rule'), that: W('l05', 'അത്'), crack: W('l05', 'പൊട്ടി'),
    l6: S('l06'), sway: W('l06', 'കുഴഞ്ഞു'), fund: W('l06', 'funding'), crash: W('l06', 'ഇടിഞ്ഞു'),
    frost1: W('l07', 'രണ്ടു'), frost2: W('l07', 'തവണ'), winter: W('l07', 'AI winter'),
    // beat 3
    b3: S('l08'), examples: W('l08', 'examples'), dict: S('l09'), bounce: W('l09', 'കൊടുക്ക'),
    pour: S('l10'), tap1: W('l10', 'പട്ടി'), tap2: W('l10', 'ചൂണ്ടി'), tap3: W('l10', 'അത്രേ'),
    l11: S('l11'), label: W('l11', 'label'), data: W('l11', 'data'),
    // beat 4
    b4: S('l12'), nodes: S('l12') + 0.85, net: W('l12', 'neural'), trophy: W('l12', 'image'), sweep: W('l12', 'തൂത്തു'),
    sums: W('l13', 'കണക്ക'), gpu: W('l13', 'GPU'), lanes: W('l13', 'ഏറ്റെടു'),
    y2017: S('l14'), transformer: W('l14', 'Transformer'), lift: W('l14', 'ഓരോ'), threads: W('l14', 'മറ്റെല്ലാ'), look: W('l14', 'നോക്കും'),
    split: W('l15', 'പണി'), shoot: W('l15', 'വീതി'), swell: W('l15', 'Model'), compute: W('l15', 'compute'),
    // beat 5
    b5: S('l16'), chatgpt: W('l16', 'ChatGPT'), typing: W('l16', 'Type'),
    knock: W('l17', 'ഇന്നത്തെ'), slot: W('l17', 'orders'), unknown: W('l17', 'അറിയില്ല'),
    sheet: S('l18'), slide: W('l18', 'prompt'), lit: W('l18', 'context'),
    // beat 6
    b6: S('l19'), arm: W('l19', 'agent'), grab: W('l19', 'പണി'), stamp: W('l19', 'ചെയ്യും'),
    chain: S('l20'), red: W('l20', 'തെറ്റാൻ'), snag: W('l20', 'chance'),
    irreversible: W('l21', 'തിരിച്ചെടു'), evals: W('l21', 'evals'), rails: W('l21', 'guardrails'), human: W('l21', 'human'), pass: W('l21', 'വേണം'),
    // beat 7
    b7: S('l22'), ring: [W('l22', 'Rules'), W('l22', 'data'), W('l22', 'compute'), W('l22', 'context'), W('l22', 'reliability')],
    moved: W('l22', 'Bottleneck'), l23: S('l23'), collapse: W('l23', 'Bottleneck'), lock: W('l23', 'കണ്ടു'), design: W('l23', 'Design'), loop: W('l23', 'അവിടെ'),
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
