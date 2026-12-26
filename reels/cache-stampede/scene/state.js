// The whole film as one function of time: what each object does at time t.
import { clamp, lerp, V } from 'kit';
import { track } from './clock.js';
import { SLOT } from './fx.js';
export function makeState(K) {
  const board = [[-9, '2010', 'SITE   UP', 'w'], [K.answers, 'HIT ', '  CACHE  ', 'g'], [K.gone, 'MISS', '  CACHE  ', 'r'], [K.l10 - 0.1, '1000', 'REQUESTS ', 'r'], [K.l13 - 0.25, '2010', 'SITE   UP', 'w'], [K.errors, '2010', 'DB ERRORS', 'r'], [K.fixed - 0.1, '2010', 'VALUE  OK', 'g'], [K.turned + 0.1, '2010', 'SITE DOWN', 'r'], [K.off + 0.3, 'MISS', '  CACHE  ', 'r'], [K.not, 'ONE ', 'DB  TRIP ', 'g'], [K.l21, 'OLD ', 'COPY  OK ', 'w'], [K.l22 - 0.5, 'HIT ', '  CACHE  ', 'g'], [K.empty, 'MISS', '  CACHE  ', 'r'], [K.empty + 0.75, '2010', 'SITE   UP', 'w']];
  const board1 = [[-9, '2010', 'SITE   UP', 'w'], [K.down + 0.1, '2010', 'SITE DOWN', 'r']];
  const flick = (d, t) => (d < 0 ? 1 + 0.05 * Math.sin(t * 5) : Math.max(0, d < 0.34 ? [0.25, 1.35, 0.15, 0.8, 0.1][Math.min(4, (d / 0.068) | 0)] : 0.1 * (1 - (d - 0.34) / 0.25)));
  const cardIn = K.inFront + 0.35, filled = K.thousand + 0.12, lost = K.every + 0.2;
  const light = [[K.home, 0], [cardIn, 0], [cardIn + 0.25, 1.35], [cardIn + 0.7, 1], [K.timer, 1], [K.zero, 0.5], [K.gone, 0.42], [K.gone, 0], [K.l11, 0], [K.longer, 0.3], [K.l13 - 0.1, 0.3], [K.l13 - 0.1, 1], [lost, 0.9], [lost, 0], [K.l15, 0], [K.deleted - 0.1, 0.45], [K.deleted, 0], [K.off + 0.3, 0], [K.off + 0.3, 0.5], [K.oldCopy - 0.1, 0.5], [K.oldCopy + 0.3, 0.95], [filled, 0.7], [filled + 0.2, 1.2], [K.l21 - 0.05, 1], [K.l21 - 0.05, 0.6], [K.keep, 0.6], [K.keep + 0.35, 1], [K.l22 - 0.05, 1], [K.l22 - 0.05, 1], [K.empty, 0.95]];
  const hue = [[K.timer, 0], [K.zero, 0.95], [K.gone + 2.4, 0.95], [K.l11, 1.6], [K.l13 - 0.1, 1.6], [K.l13 - 0.1, 0], [K.invalid - 0.02, 0], [K.invalid + 0.15, 1.95], [K.deleted + 2.3, 1.95], [K.off + 0.3, 1.95], [K.off + 0.3, 1], [filled, 1], [filled + 0.15, 0], [K.l21 - 0.05, 0], [K.l21 - 0.05, 1], [K.l22 - 0.05, 1], [K.l22 - 0.05, 0]];
  const build = [[K.gone, 1], [K.gone, 0], [K.l11, 0], [K.longer - 0.1, 0.42], [K.more, 0.47], [K.l13 - 0.1, 0.47], [K.l13 - 0.1, 1], [lost, 1], [lost, 0], [K.l15, 0], [K.deleted, 0.66], [K.deleted, 0], [K.off + 0.3, 0], [K.off + 0.3, 1]];
  const speed = [[K.home, 0.35], [K.out, 0.5], [K.ask, 0.1], [K.timer, 0.05], [K.sameMoment, 0.05], [K.l10, 1.1], [K.slows, 1.1], [K.longer, 0.2], [K.l13, 0.2], [K.every, 0.1], [K.l14, 1.5], [K.choked, 1.5], [K.choked + 0.06, 0], [K.off, 0], [K.l18, 0.1], [K.l20, 0.7], [K.not, 0.1]];
  const ang = [0]; for (let i = 0; i < K.end * 60 + 2; i++) ang.push(ang[i] + track(i / 60, speed) / 60);
  const gearAt = (t) => ang[Math.floor(t * 60)] + (ang[Math.floor(t * 60) + 1] - ang[Math.floor(t * 60)]) * ((t * 60) % 1);
  const between = (t, a, b) => t >= a && t < b, runFrom = (t, at) => K.down - 0.1 + Math.max(0, t - at);
  const HOLD = { x: 1.62, z: 1.35 }, START = { x: 1.3, z: 2.35 };
  const path = [[1.3, 2.35], [2.55, 0.6], [1.4, -2.6], [0, -5], [0, -12.0]], len = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const walk = (s) => { let i = 0; while (i < len.length - 1 && s > len[i]) s -= len[i++]; const u = clamp(s / len[i]); return { x: lerp(path[i][0], path[i + 1][0], u), z: lerp(path[i][1], path[i + 1][1], u), dir: Math.atan2(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]), end: i === len.length - 1 && u >= 1 }; };
  const toLamp = (p) => Math.atan2(-p.x, -p.z);
  function actorAt(t) {
    if (between(t, K.l15 - 0.25, K.l16)) { const up = track(t, [[K.l15, 0.2], [K.catch_, 0.62], [K.bad, 0.5], [K.deleted - 0.5, 0.5], [K.deleted - 0.14, 1], [K.deleted, 0.35], [K.l16, 0.1]]); return { ...HOLD, h: toLamp(HOLD) - 0.25, run: 0, up, lean: track(t, [[K.deleted - 0.4, 0], [K.deleted - 0.14, -0.12], [K.deleted + 0.05, 0.3], [K.l16, 0.05]]) }; }
    if (between(t, K.off + 0.3, K.goes)) return { ...START, h: Math.PI + 0.35, run: 0, up: track(t, [[K.l18, 0.55], [K.token, 0.72], [K.token + 0.12, 0.62], [K.goes, 0.6]]) };
    if (between(t, K.goes, K.l19)) { const d = t - K.goes, a = walk(7.4 * Math.max(0, d - 0.5 * Math.min(d, 0.25))); const b = walk(7.4 * d + 0.7); return { x: a.x, z: a.z, h: d < 0.15 ? lerp(Math.PI + 0.35, a.dir, d / 0.15) : Math.atan2(b.x - a.x, b.z - a.z), run: a.end ? 0 : clamp(d / 0.2), up: 0.55 }; }
    if (between(t, K.l19, K.not)) { const go = K.trip + 0.5, d = Math.max(0, t - go); return { x: 0.15, z: -11.9 + d * d * 6, h: Math.PI * (1 - clamp(d / 0.22)), run: clamp(d / 0.2), up: track(t, [[K.l20, 0.9], [K.trip + 0.35, 1], [go + 0.15, 0.55]]) }; }
    if (between(t, K.not, K.l22 - 0.05)) { const u = clamp((t - K.not) / 0.42), e = 1 - (1 - u) * (1 - u), p = { x: lerp(3.6, 1.55, e), z: lerp(1.1, 1.4, e) }; return { ...p, h: lerp(-Math.PI / 2, toLamp(p) - 0.2, e), run: 1 - e, up: track(t, [[K.not, 0.55], [K.thousand, 0.9], [K.l21 - 0.1, 0.2], [K.l21 - 0.1, 0.62]]) }; }
    return null;
  }
  const arc = (a, b, u, h) => a.clone().lerp(b, u).add(V(0, h * 4 * u * (1 - u), 0)), ez = (u) => u * u * (3 - 2 * u);
  return (t) => {
    const first = t < K.home, w = first ? K.world(t) : t, d = w - K.down, dark = track(t, [[K.off, 0], [K.off + 0.55, 1], [K.l17 - 0.12, 1], [K.l17 + 0.05, 0]]);
    const sick = first ? clamp((w - 3) / 5) : track(t, [[K.l10, 0], [K.l12, 0.8], [K.l13 - 0.1, 1], [K.l13 - 0.1, 0], [K.l14, 0.2], [K.choked, 1], [K.off, 1], [K.off + 0.3, 0]]);
    // rows of roof lights go out from the vault to the switch, and come back the same way
    const on = (z) => { const k = (z + 14) / 52; return t < K.off || t > K.l18 ? 1 : t < K.l17 - 0.1 ? 1 - clamp((t - K.off - 0.06 - k * 0.42) / 0.05) : clamp((t - K.l17 - k * 0.5) / 0.08); };
    const hit = first ? clamp(d / 0.25) : track(t, [[K.gone, 0], [K.gone + 0.2, 1], [K.l13 - 0.1, 1], [K.l13 - 0.1, 0], [lost, 0], [lost + 0.2, 1], [K.off, 1], [K.l17, 0.3], [filled, 0.3], [filled + 0.3, 0]]);
    let k = first ? flick(d, w) : track(t, light); if (t > K.empty) k = t < K.empty + 0.34 ? [0.3, 1.2, 0.1, 0.7, 0.05][Math.min(4, ((t - K.empty) / 0.068) | 0)] : track(t, [[K.empty + 0.34, 0.05], [K.empty + 0.8, 0.05], [K.empty + 0.95, 1.4], [K.end - 0.4, 1]]);
    const lamp = { w, k: k * (dark > 0 && t < K.l17 ? 1 - dark : 1), hue: first ? 0 : track(t, hue), build: first ? 1 : track(t, build), card: first || t > cardIn - 0.02, markA: between(t, K.invalid - 0.06, lost) ? clamp((t - K.invalid + 0.06) / 0.14) : 0,
      ringP: t < K.l8 ? clamp(1 - (t - K.timer - 0.15) / (K.zero - K.timer - 0.15)) : t < K.empty + 0.5 ? clamp(1 - (t - K.l23) / (K.empty - K.l23)) : 1, ringA: track(t, [[K.timer, 0], [K.timer, 1], [K.gone, 1], [K.gone + 0.15, 0], [K.l23 - 0.01, 0], [K.l23, 1], [K.empty + 0.3, 1], [K.empty + 0.6, 0]]),
      burst: between(t, K.gone, K.l8) ? t - K.gone : between(t, lost, lost + 2.2) ? t - lost : t - K.deleted, smokeT: first ? d : -1, plateK: track(t, [[K.home, 0], [K.cache - 0.05, 0], [K.cache + 0.1, 0.9], [K.ask + 1, 0.25], [K.timer, 0]]) };
    const crack = first ? clamp((w - K.crack) / 1.3) : track(t, [[K.choked, 0], [K.choked + 0.9, 0.55], [K.off, 0.7], [K.off + 0.3, 0.7], [K.off + 0.3, 0]]);
    const slam = first ? clamp((w - K.same + 0.4) / 0.4) : track(t, [[K.l10 - 0.5, 0], [K.l10 + 0.5, 0.8], [K.l13 - 0.1, 1], [K.l13 - 0.1, 0], [K.l14 - 0.2, 0.3], [K.choked, 1.3], [K.off, 1], [K.off + 0.2, 0]]);
    const red = first ? 0.5 * slam + 0.9 * crack : track(t, [[K.l10, 0], [K.slows, 0.9], [K.l12, 1.6], [K.l13 - 0.1, 1.6], [K.l13 - 0.1, 0], [K.l14, 0.3], [K.choked, 1.7], [K.off, 1.7], [K.off + 0.2, 0]]);
    const vault = { w, crack, slam, red, gear: first ? 0.9 * clamp((w - K.l2) / 2.2) : gearAt(t), jam: first ? slam * 0.5 : track(t, [[K.slows, 0], [K.longer, 0.4], [K.l13, 0.4], [K.l13, 0], [K.choked, 0], [K.choked + 0.05, 1], [K.off, 1], [K.off + 0.2, 0]]), board: first ? board1 : board, bt: w, power: on(-14), clock: first ? w * 0.35 : t < K.timer ? 0.35 : t < K.l13 ? 0.35 + track(t, [[K.timer, 0], [K.zero, 6.28]]) : 0.05 };
    // main crowd: home until a run starts, then packed at the vault
    const run2 = K.surge - 0.2, run3 = K.every + 0.15, rc = first ? w : t < run2 ? 0 : t < K.l13 - 0.1 ? runFrom(t, run2) : t < run3 ? 0 : t < K.off + 0.3 ? runFrom(t, run3) : 0;
    const ec = between(t, K.more - 0.5, K.l13 - 0.1) ? t - K.more + 0.5 : between(t, K.fixed + 0.1, K.off + 0.3) ? t - K.fixed - 0.1 : between(t, K.l22 - 0.05, K.end - 0.7) ? 0 : null;
    const crowd = { w, rc, ec, up: track(t, [[K.l10 - 0.5, 0], [K.requests - 0.2, 1], [K.l11, 1], [K.slows, 0], [K.l13 - 0.1, 0], [K.l13 - 0.1, 1], [run3, 1], [run3 + 0.4, 0]]), toss: t > run3 && t < run3 + 2 ? t - run3 : 0, clear: between(t, K.l8, K.turns) || between(t, K.l19, K.l20) ? 0.9 : 1.45 };
    const threads = { w, side: between(t, K.l19, K.l20) ? 1 : 0, amber: between(t, K.off, filled) || between(t, K.l21 - 0.05, K.l22 - 0.05), r: 0, a: 0 };
    if (between(t, K.ask, K.l7)) Object.assign(threads, { r: (t - K.answers + 0.3) * 11, a: 0.65 * (1 - clamp((t - K.timer + 0.35) / 0.35)) }); else if (between(t, K.oldCopy - 0.15, K.l20)) Object.assign(threads, { r: (t - K.oldCopy + 0.15) * 16, a: 0.5 }); else if (between(t, filled, K.l21 - 0.05)) Object.assign(threads, { r: (t - filled) * 18, a: 0.2 }); else if (between(t, K.keep, K.l22 - 0.05)) Object.assign(threads, { r: (t - K.keep) * 14, a: 0.28 }); else if (between(t, K.l22 - 0.05, K.empty)) Object.assign(threads, { r: 60, a: 0.6 * (1 - clamp((t - K.l23 + 0.3) / 0.35)) });
    const token = (hand) => { if (!between(t, K.l18 - 0.05, K.l19)) return [null]; const f = K.token - t, p = hand.clone().add(V(0, 0.09, -0.03)); if (f > 0) { p.y += 4.2 * f * f + 0.7 * f; return [p, [f * 11, 0, Math.PI / 2]]; } return [p, [0, 0.12 * Math.sin(t * 5), Math.PI / 2]]; };
    const hero = (hand) => {
      const inHand = hand.clone().add(V(0, 0.2, 0.02));
      if (between(t, K.out - 0.35, cardIn)) { const o = clamp((t - K.out + 0.35) / 0.6), u = ez(clamp((t - K.out - 0.25) / (cardIn - K.out - 0.25))), a = SLOT.clone().add(V(0, 0, 0.55 * o)); return { p: u > 0 ? arc(a, V(0, 1.93, 0), u, 1.1) : a, rot: [-1.45 * (1 - u), u * 6.28, 0], s: 1 }; }
      if (between(t, K.l15 - 0.45, K.deleted - 0.05)) { const u = ez(clamp((t - K.l15 + 0.45) / (K.catch_ + 0.35 - K.l15 + 0.45))); return { p: arc(SLOT, inHand, u, 1.0), rot: [(1 - u) * 11, track(t, [[K.catch_ + 0.2, 2.4], [K.bad, 0.85], [K.deleted, 0.5]]) + (1 - u) * 5, (1 - u) * 4], bad: true }; }
      if (between(t, K.l20 - 0.1, K.not)) { const u = ez(clamp((t - K.trip + 0.1) / 0.42)); return { p: arc(SLOT.clone().add(V(0, 0, 0.35)), inHand, u, 0.15), rot: [0.2, Math.PI - 0.45, 0] }; }
      if (between(t, K.not, filled)) { const u = ez(clamp((t - K.thousand + 0.12) / 0.24)); return { p: arc(inHand, V(0, 1.93, 0), u, 0.5), rot: [0, 0.3 * (1 - u), 0], s: 1 }; }
      if (between(t, K.l21 - 0.05, K.l22 - 0.05)) return { p: inHand, rot: [-0.1, 0.75, 0.06], bad: true };
      return null;
    };
    const loopA = track(t, [[K.l12 - 0.2, 0], [K.l12 + 0.4, 1], [K.l13 - 0.1, 1.3], [K.l13 - 0.1, 0]]);
    return { dark, hall: { w, hit, sick, on }, lamp, vault, crowd, threads, token, hero, actor: actorAt(t), errors: t < K.l16 ? t - K.errors : t < K.off + 0.3 ? 9 : -1,
      gate: [track(t, [[K.l17, 0], [K.l17 + 0.95, 1], [K.l22 - 0.05, 1], [K.l22 - 0.05, 0]]), track(t, [[K.goes, 0], [K.goes + 0.6, 1], [K.l19 + 0.4, 1], [K.l19 + 1, 0], [K.l20 - 0.05, 0], [K.l20 - 0.05, 1], [K.not, 1], [K.not, 0]])],
      loop: [loopA, (t - K.l12) * (0.5 + 0.35 * (t - K.l12)), track(t, [[K.l12, 0.62], [K.bigger - 0.2, 0.78], [K.l13, 1.12]])], title: [clamp((t - K.l9 - 0.25) / 0.7), between(t, K.l9, K.l10) ? 1 : 0], sw: [between(t, K.l16, K.l17), clamp((t - K.off + 0.12) / 0.12) ** 2],
      fill: first ? clamp((w - 3) / 0.8) * clamp((K.protects - w) / 1.2) : between(t, K.l8, K.turns) || between(t, K.l19, K.l20) ? 0.8 : between(t, K.l14, K.l15 - 0.25) ? 0.15 : between(t, K.turns, K.l9) || between(t, K.l10, K.slows) ? 0.9 : between(t, K.every, K.l14) ? 0.6 : 0 };
  };
}
