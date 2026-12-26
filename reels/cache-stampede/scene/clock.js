// The only clock. Every time comes from a spoken word in lines.json, so a new recording moves the picture with it.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (k) => k * k * (3 - 2 * k);
export function makeClock(lines, DUR) {
  const L = Object.fromEntries(lines.map((l) => [l.id, l]));
  const W = (id, word, nth = 0) => { const l = L[id]; let i = -1; for (let n = 0; n <= nth; n++) { i = l.tts.indexOf(word, i + 1); if (i < 0) throw new Error(`${word} not in ${id}`); } return l.words.findLast((w) => w[0] <= i)[1]; };
  const S = (id) => L[id].start;
  const K = {
    down: W('l01', 'down'), l2: S('l02'), same: W('l02', 'same'), l3: S('l03'), crack: S('l03') + 0.35, protects: W('l03', 'protects'),
    rewind: W('l03', 'protects') + 0.22, home: S('l04') + 0.55,
    slow: W('l04', 'slow'), out: W('l04', 'So'), copy: W('l04', 'copy'), inFront: W('l04', 'front'), cache: W('l04', 'cache'), ask: S('l05'), answers: W('l05', 'answers'), barely: W('l05', 'barely'),
    timer: S('l06'), old: W('l06', 'old'), l7: S('l07'), zero: W('l07', 'zero'), gone: W('l07', 'gone'), l8: S('l08'), turns: W('l08', 'turns'), surge: W('l08', 'At'), sameMoment: W('l08', 'same'), l9: S('l09'), stampede: W('l09', 'stampede'),
    l10: S('l10'), requests: W('l10', 'requests'), l11: S('l11'), slows: W('l11', 'slows'), longer: W('l11', 'longer'), more: W('l11', 'even'), l12: S('l12'), bigger: W('l12', 'bigger'),
    l13: S('l13'), setting: W('l13', 'one setting'), invalid: W('l13', 'invalid'), every: W('l13', 'every'), l14: S('l14'), choked: W('l14', 'choked'), errors: W('l14', 'sent'), l15: S('l15'), catch_: W('l15', 'each'), bad: W('l15', 'bad'), deleted: W('l15', 'deleted'),
    l16: S('l16'), fixed: W('l16', 'fixed'), coming: W('l16', 'crowd'), turned: W('l16', 'turned'), off: W('l16', 'off'),
    l17: S('l17'), l18: S('l18'), token: W('l18', 'token'), goes: W('l18', 'goes'), l19: S('l19'), waits: W('l19', 'waits'), oldCopy: W('l19', 'old'), l20: S('l20'), trip: W('l20', 'trip'), not: W('l20', 'not'), thousand: W('l20', 'thousand'), l21: S('l21'), fails: W('l21', 'fails'), keep: W('l21', 'keep'),
    l22: S('l22'), crowd: W('l22', 'crowd'), l23: S('l23'), ship: W('l23', 'ship'), what: W('l23', 'what'), empty: W('l23', 'empty'), end: DUR,
  };
  // Beat 1 runs on world time, which plays forward, stops, then rewinds.
  const e = (u) => (u < 0.5 ? 8 * u ** 4 : 1 - (-2 * u + 2) ** 4 / 2);
  K.world = (t) => t < K.protects ? t : t < K.rewind ? K.protects : lerp(K.protects, 0.15, e(clamp((t - K.rewind) / (K.home - K.rewind))));
  return K;
}
// Value over time from [time, value] pairs. Two pairs at one time make a hard step.
export function track(t, k) { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const [a, x] = k[i - 1], [b, y] = k[i]; return lerp(x, y, smooth((t - a) / (b - a))); } return k[k.length - 1][1]; }
export function makeCues(K) {
  const c = [], add = (t, type, strength = 0.6) => c.push({ t: +t.toFixed(3), type, strength });
  add(0.3, 'whoosh', 0.6); add(K.down, 'hit', 1); add(K.down + 0.12, 'glass', 0.7); [0, 1, 2, 3].forEach((i) => add(K.down + 0.25 + i * 0.1, 'tick', 0.5));
  add(K.l2, 'whoosh', 0.6); add(K.same, 'hit', 0.9); add(K.crack, 'shatter', 0.8); add(K.protects, 'hit', 1); add(K.home - 0.1, 'riser', 0.9);
  add(K.home, 'tick', 0.5); add(K.slow, 'hit', 0.4); add(K.out, 'paper', 0.8); add(K.copy, 'whoosh', 0.5); add(K.inFront + 0.35, 'glass', 0.7); add(K.cache, 'chime', 0.9); add(K.answers, 'chime', 0.7); add(K.ask, 'whoosh', 0.5);
  for (let i = 0; i < 9; i++) add(K.timer + 0.15 + i * (K.zero - K.timer - 0.15) / 9, 'tick', 0.4 + i * 0.05); add(K.zero, 'hit', 0.6); add(K.gone, 'shatter', 0.8);
  add(K.turns, 'whoosh', 0.8); add(K.sameMoment, 'riser', 0.6); add(K.sameMoment, 'hit', 0.8); add(K.l9, 'whoosh', 0.9); add(K.stampede, 'hit', 1);
  add(K.l10, 'whoosh', 0.8); add(K.requests, 'paper', 0.8); add(K.slows, 'hit', 0.8); add(K.longer - 0.1, 'whoosh', 0.9); add(K.longer + 0.2, 'glass', 0.5); add(K.more, 'whoosh', 0.7); add(K.l12, 'whoosh', 0.6); add(K.bigger, 'riser', 0.9);
  [0, 1, 2, 3].forEach((i) => add(K.l13 + i * 0.09, 'tick', 0.6)); add(K.invalid, 'hit', 0.9); add(K.every, 'paper', 0.9); add(K.every + 0.2, 'shatter', 0.5); add(K.choked, 'hit', 1); add(K.errors, 'shatter', 0.6); add(K.errors + 0.3, 'paper', 0.8);
  add(K.l15, 'whoosh', 0.7); add(K.catch_ + 0.35, 'paper', 0.7); add(K.deleted, 'shatter', 1); add(K.deleted, 'hit', 0.9); add(K.fixed, 'chime', 0.5); add(K.coming, 'whoosh', 0.6); add(K.off, 'hit', 1);
  add(K.l17 + 0.1, 'whoosh', 0.6); add(K.l17 + 0.9, 'hit', 0.6); add(K.token, 'glass', 0.9); add(K.token + 0.1, 'chime', 0.6); add(K.goes, 'whoosh', 0.6); add(K.oldCopy, 'chime', 0.6); add(K.trip, 'paper', 0.8); add(K.thousand, 'chime', 1); add(K.fails, 'hit', 0.5); add(K.keep, 'chime', 0.6);
  add(K.l22, 'whoosh', 0.8); add(K.crowd, 'hit', 0.6); for (let i = 0; i < 6; i++) add(K.l23 + i * (K.empty - K.l23) / 6, 'tick', 0.45 + i * 0.05); add(K.empty, 'hit', 0.9); add(K.empty + 0.9, 'whoosh', 0.8);
  return c.sort((a, b) => a.t - b.t);
}
