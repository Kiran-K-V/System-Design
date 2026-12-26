// Labelled data: cards flip into photos, a definition bounces off, dogs pour in and get tagged, then untagged ones jam.
import { THREE, group, mesh, std, card, plate, ctex, textLine, photoFace, makeHand, tube, burst, V, clamp, lerp, rng, pr, sp, ease, EASE } from './kit.js';
import { ruleFace, neckRing } from './props.js';
import { MOUTH } from './bottle.js';

const bez = (a, b, c, d, u, out) => { const v = 1 - u; return out.set(0, 0, 0).addScaledVector(a, v * v * v).addScaledVector(b, 3 * v * v * u).addScaledVector(c, 3 * v * u * u).addScaledVector(d, u * u * u); };
export const photoCard = (parent, v, w = 0.95, h = 1.12, o = {}) => card(parent, w, h, { d: 0.07, face: photoFace(v), ...o });
// the flat jam of untagged cards (shared with the pixel match cut in beat 4)
export const JAM = (() => { const R = rng(41); return Array.from({ length: 13 }, (_, i) => ({ x: (R() - 0.5) * 0.2, y: 3.72 + i * 0.2, z: (R() - 0.5) * 0.2, rx: -1.15 + R() * 0.45, ry: (R() - 0.5) * 0.3, rz: (R() - 0.5) * 0.7, v: i % 6 })); })();

export default function beat3({ K, scene }) {
  const g = group(scene), R = rng(57), P = V();
  // match cut: the shattered rule cards turn over into photo tiles and float to the mouth
  const hover = [[-2.3, 5.05], [-1.3, 5.65], [0, 5.75], [1.3, 5.65], [2.3, 5.05], [-2.55, 3.95], [2.55, 3.95], [-2.75, 2.85]];
  const flips = hover.map(([x, y], i) => ({ o: card(g, 0.86, 0.92, { d: 0.08, edge: 0xfdfaf2, face: ruleFace(i), back: photoFace(i % 6) }), to: V(x, y, 0.3 + (i % 3) * 0.25), from: V((R() - 0.5) * 0.5, 3.8 + i * 0.17, 0.2), r: (R() - 0.5) * 0.3 }));
  // definition page
  const page = card(g, 1.75, 2.05, { d: 0.12, edge: 0xe9e2d0, face: (q, W, H) => { q.fillStyle = '#fffdf6'; q.fillRect(0, 0, W, H); textLine(q, 'DOG', W * 0.09, H * 0.13, H * 0.15, '#171310', W * 0.8, 'left'); textLine(q, 'noun', W * 0.09, H * 0.25, H * 0.075, '#8a5a12', W, 'left'); q.fillStyle = '#171310'; q.fillRect(W * 0.09, H * 0.31, W * 0.82, 4); ['A domesticated', 'carnivorous mammal', 'with a long snout,', 'kept as a pet or', 'for work.'].forEach((s, i) => textLine(q, s, W * 0.09, H * (0.41 + i * 0.11), H * 0.078, '#2c2620', W * 0.84, 'left')); } });
  const clink = burst(g, 22, 0xdff6ff, 71, 0.07);
  // hero dog cards: each arrives, gets tapped, gets a tag, drops in
  const taps = [K.tap1, K.tap2, K.tap3];
  const station = V(-0.7, 6.5, 0.9);
  const heroes = taps.map((at, i) => {
    const h = group(g); photoCard(h, [0, 1, 3][i], 1.65, 1.9);
    const tag = group(h, 0.55, -0.9, 0.12); tag.userData.s = 1.2;
    card(tag, 0.95, 0.46, { d: 0.06, edge: 0x43d18a, face: (q, W, H) => { q.fillStyle = '#43d18a'; q.fillRect(0, 0, W, H); q.fillStyle = '#0d2a1b'; q.beginPath(); q.arc(W * 0.12, H / 2, H * 0.09, 0, 7); q.fill(); textLine(q, 'dog', W * 0.57, H * 0.54, H * 0.66, '#06200f'); } });
    mesh(tube([V(-0.36, 0, 0.04), V(-0.55, 0.22, 0.05), V(-0.35, 0.4, -0.02)], 0.015), std(0xf4ead2), tag);
    return { h, tag, at };
  });
  const hand = makeHand(g); hand.scale.setScalar(0.8);
  // the stream behind the heroes
  const stream = Array.from({ length: 12 }, (_, i) => ({ o: photoCard(g, i % 6, 0.7, 0.82), ph: i / 12 }));
  const P0 = V(-3.6, 7.2, -0.3), P1 = V(-1.6, 8.3, 0.3), P2 = V(0, 7.0, 0.15), P3 = V(0, 4.9, 0.1);
  // untagged pile-up
  const jam = JAM.map((j) => ({ o: photoCard(g, j.v, 1.12, 1.0), j }));
  const hang = group(g, 0, 3.62, 0);
  const ring = neckRing(hang, 0x43d18a, '#43d18a', 'DATA', 1.45); ring.userData.plate.position.set(1.55, -0.55, 0.9); ring.userData.plate.userData.s = 1.3; ring.userData.plate.scale.setScalar(1.25);
  mesh(tube([V(0.82, 0, 0.2), V(1.25, 0.02, 0.75), V(1.35, -0.35, 0.92)], 0.02), std(0xf4ead2), ring);

  return (t) => {
    g.visible = t >= K.b3 && t < K.b4 + 0.15; if (!g.visible) return;
    // turn-over burst
    flips.forEach((f, i) => {
      const u = EASE.premium(pr(t, K.b3 + i * 0.03, 0.9)), turn = EASE.move(pr(t, K.b3 + 0.12 + i * 0.05, 0.8));
      const go = EASE.move(pr(t, K.dict - 0.25 + i * 0.03, 0.7)), ex = sp(t, K.examples, 'pop');
      f.o.visible = go < 1;
      f.o.position.lerpVectors(f.from, f.to, u); f.o.position.y += Math.sin(u * Math.PI) * 0.6 + Math.sin(t * 2.2 + i) * 0.06;
      // on "examples" the tiles lean toward the mouth, then get out of the way
      f.o.position.x *= 1 - 0.22 * ex; f.o.position.y = lerp(f.o.position.y, MOUTH + 0.65 + (f.to.y - MOUTH - 0.65) * 0.6, ex);
      f.o.position.x += (f.to.x < 0 ? -1 : 1) * go * 4; f.o.position.y += go * 1.5;
      f.o.rotation.set(0, turn * Math.PI, f.r + (1 - u) * 1.5); f.o.scale.setScalar((0.6 + 0.4 * u) * (1 + 0.15 * Math.sin(pr(t, K.examples + i * 0.05, 0.4) * Math.PI)));
    });
    // definition flies in, hits the rim, falls away
    const fly = pr(t, K.dict - 0.1, K.bounce - K.dict + 0.1), after = t - K.bounce;
    page.visible = t >= K.dict - 0.1 && t < K.pour + 0.45;
    if (after < 0) { const u = EASE.exit(fly) * 0.35 + fly * 0.65; page.position.set(lerp(-4.0, -0.5, u), lerp(7.4, MOUTH + 1.05, u * u), 0.5); page.rotation.set(0, 0.25, lerp(0.7, -0.28, u)); }
    else { page.position.set(-0.5 - after * 1.7, MOUTH + 1.05 + after * 3.2 - after * after * 5.2, 0.6 + after * 0.5); page.rotation.set(after * 1.4, 0.25 + after * 0.8, -0.28 + after * 3.4); }
    page.scale.set(1 + 0.12 * Math.exp(-Math.abs(after) * 18), 1 - 0.14 * Math.exp(-Math.abs(after) * 18), 1);
    clink(t, K.bounce, V(-0.35, MOUTH + 0.05, 0.85), 2.2, 0.6);
    // heroes
    let tapDip = 0;
    heroes.forEach((h, i) => {
      const inAt = i === 0 ? K.pour : taps[i - 1] + 0.14, outAt = h.at + 0.3;
      const a = sp(t, inAt, 'snappy'), out = EASE.move(pr(t, outAt, 0.5));
      h.h.visible = t >= inAt && out < 1;
      const hit = Math.exp(-Math.pow((t - h.at) * 14, 2)); if (t > h.at - 0.3) tapDip = Math.max(tapDip, hit);
      h.h.position.set(lerp(-3.4, station.x, a), lerp(7.3, station.y, a) - hit * 0.12, station.z);
      bez(h.h.position.clone(), V(-0.1, 7.0, 0.9), V(0, 6.0, 0.2), V(0, 3.9, 0.1), out, P); h.h.position.copy(P);
      h.h.scale.setScalar(1 - 0.45 * out); h.h.rotation.set(0, 0.12 * (1 - out), -0.08 + out * 0.6);
      const tg = sp(t, h.at); h.tag.visible = t >= h.at; h.tag.scale.setScalar(Math.max(0.001, tg * 1.2)); h.tag.rotation.z = -0.1 + 0.3 * Math.exp(-(t - h.at) * 4) * Math.sin((t - h.at) * 14);
    });
    // hand: taps the heroes, then keeps tagging slowly while cards pile up
    const hIn = sp(t, K.pour + 0.05, 'card'), slow = t > K.l11 ? Math.pow(Math.max(0, Math.sin((t - K.l11) * 2.6)), 6) : 0;
    hand.visible = t >= K.pour;
    const jammed = ease(t, K.l11 - 0.1, 0.6);
    const dip = Math.max(tapDip, slow);
    hand.position.set(lerp(3.6, lerp(0.45, 1.75, jammed), hIn) - dip * 0.22, lerp(8.2, lerp(7.3, 6.1, jammed), hIn) - dip * 0.3, 1.25);
    hand.rotation.z = -0.78;
    // background stream
    stream.forEach((s, i) => {
      const on = t >= K.pour + i * 0.12 && t < K.l11 + 0.9;
      const u = (((t - K.pour) * 0.36 - s.ph) % 1 + 1) % 1; s.o.visible = on && u < 0.98;
      bez(P0, P1, P2, P3, u, s.o.position); s.o.position.z -= 0.35; s.o.scale.setScalar((u > 0.75 ? 1 - (u - 0.75) * 2 : 1) * (1 - ease(t, K.l11 + 0.3, 0.6))); s.o.rotation.set(0, Math.sin(u * 7 + i) * 0.4, -u * 1.2 + i);
    });
    // untagged cards jam flat across the neck, faster than one hand can tag
    jam.forEach(({ o, j }, i) => {
      const at = K.l11 + 0.15 + (K.data - K.l11) * Math.pow(i / 13, 0.7) * 1.05;
      const u = pr(t, at, 0.5); o.visible = t >= at && t < K.b4 + 0.05;
      bez(V(i % 2 ? -3.6 : 3.6, 7.4 + (i % 3) * 0.3, 0.6), V(i % 2 ? -1.2 : 1.2, 8.4, 0.5), V(0, 7.4, 0.2), V(j.x, j.y, j.z), EASE.premium(u), o.position);
      o.rotation.set(j.rx * u, j.ry, j.rz + (1 - u) * (i % 2 ? 2.4 : -2.4));
    });
    const d = sp(t, K.data); hang.visible = t >= K.data;
    ring.scale.setScalar(lerp(1.8, 1, Math.min(d, 1.08))); ring.userData.plate.rotation.z = 0.25 * Math.exp(-(t - K.data) * 2.2) * Math.sin((t - K.data) * 8);
  };
}
