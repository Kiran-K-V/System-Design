// Hand-written rules: cards stack, break each other, collapse; funding falls; two waves of frost.
import { THREE, group, mesh, std, card, plate, RB, V, clamp, lerp, rng, pr, sp, ease, EASE } from './kit.js';
import { ruleFace, neckRing } from './props.js';

export default function beat2({ K, scene }) {
  const g = group(scene);
  const R = rng(23);
  const gap = (K.rules - K.b2 - 0.45) / 3;
  const drops = [K.b2 + 0.02, K.b2 + 0.45 + gap, K.b2 + 0.45 + 2 * gap, K.rules, K.newRule, lerp(K.newRule, K.that, 0.5), K.that, K.crack];
  const cracked = { 1: K.newRule, 2: K.that, 0: K.crack };
  const cards = drops.map((at, i) => {
    const w = i < 4 ? 1.24 : 1.5, h = 0.43;
    const whole = card(g, w, h, { d: 0.1, edge: 0xd99a2b, face: ruleFace(i) });
    let halves = null;
    if (i in cracked) halves = [-1, 1].map((s) => {
      const hg = group(g);
      const c = card(hg, w / 2, h, { d: 0.1, edge: 0xd99a2b, face: (q, W, H) => { q.save(); q.translate(s < 0 ? 0 : -W, 0); ruleFace(i)(q, W * 2, H); q.restore(); q.strokeStyle = '#3a2200'; q.lineWidth = 7; q.beginPath(); const x = s < 0 ? W - 3 : 3; q.moveTo(x, 0); for (let y = 0; y <= H; y += H / 6) q.lineTo(x + ((y / (H / 6)) % 2 ? -s * -14 : 0), y); q.stroke(); } });
      c.position.x = (s * w) / 4; return hg;
    });
    const y = 3.82 + i * 0.45;
    return { at, i, w, whole, halves, y, x: (R() - 0.5) * 0.1, rz: (R() - 0.5) * 0.12, wy: 3.75 + ((i * 3) % 8) * 0.19, wx: (R() - 0.5) * 0.22, wz: (R() - 0.5) * 0.25, wr: (R() - 0.5) * 1.1 };
  });

  // funding falls: three bars and a plate beside the neck
  const fund = group(g, 2.15, 3.75, 0.4);
  const bars = [1.25, 0.95, 1.4].map((h, i) => { const b = mesh(RB(0.3, 1, 0.3, 0.06), std(0xf2b83c, { metalness: 0.5, roughness: 0.3 }), fund, -0.4 + i * 0.4, 0, 0); return { b, h }; });
  const fplate = plate(fund, 'FUNDING', 1.45, 0.42, '#f7ad2e'); fplate.position.set(0, -0.35, 0.2);
  const arrow = group(fund, 0, 1.9, 0.2);
  const red = std(0xff4d4f, { emissive: 0xff4d4f, emissiveIntensity: 0.35 });
  mesh(RB(0.24, 0.7, 0.2, 0.05), red, arrow, 0, 0.3, 0); const head = mesh(new THREE.ConeGeometry(0.34, 0.45, 4), red, arrow, 0, -0.25, 0); head.rotation.x = Math.PI;

  // snow: falls in two waves and settles on the wedged cards
  const N = 260, flakes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), std(0xffffff, { emissive: 0xbfdfff, emissiveIntensity: 0.6 }), N); flakes.frustumCulled = false; g.add(flakes);
  const fl = Array.from({ length: N }, (_, i) => ({ x: (R() - 0.5) * (i < 90 ? 1.25 : 7), z: (R() - 0.5) * (i < 90 ? 0.7 : 4), d: R() * 1.1, s: 0.025 + R() * 0.035, land: i < 90 ? 5.28 + R() * 0.14 : -0.4, v: 2.6 + R() * 1.6, wave: i % 2 }));
  const o = new THREE.Object3D();
  const ring = neckRing(g, 0xf7ad2e, '#f7ad2e', 'RULES', 1.45);

  return (t) => {
    g.visible = t >= K.b2 - 0.05 && t < K.b3 + 0.05; if (!g.visible) return;
    // every landing jolts the cards below it
    let jolt = 0; for (const d of drops) { const u = t - (d + 0.02); if (u > 0 && u < 0.5) jolt += Math.sin(u * 34) * Math.exp(-u * 9) * 0.09; }
    const sway = ease(t, K.sway, 0.35) * (1 - ease(t, K.fund + 0.35, 0.3));
    cards.forEach((c) => {
      const u = pr(t, c.at - 0.34, 0.34), land = t - c.at;
      const vis = c.i === 0 ? t >= K.b2 : t >= c.at - 0.34;
      const col = c.i < 3 ? 0 : clamp((t - K.fund - (7 - c.i) * 0.05) / 0.55); // collapse
      const fall = col * col;
      let y = lerp(8.6, c.y, u * u) + (land > 0 ? Math.abs(Math.sin(land * 16)) * Math.exp(-land * 9) * 0.22 : 0);
      if (c.i === 0) y = c.y;
      const h = Math.max(0, c.i - 1) / 6;
      let x = c.x + jolt * (c.i % 2 ? 1 : -1) * 0.5 + sway * Math.sin((t - K.sway) * 9) * h * h * 0.75, rz = c.rz + jolt * 0.6 - sway * Math.sin((t - K.sway) * 9) * h * 0.3, z = 0.12;
      const lowC = c.i < 3 ? ease(t, K.fund + 0.2, 0.4) : 0;
      x = lerp(x, c.wx, Math.max(fall, lowC)); y = lerp(y, c.wy, Math.max(fall, lowC)) + Math.sin(Math.PI * col) * 0.35; z = lerp(z, c.wz, Math.max(fall, lowC)); rz = lerp(rz, c.wr, Math.max(fall, lowC));
      const sc = c.i < 4 ? 1 : lerp(1, 0.82, col);
      const br = c.halves ? sp(t, cracked[c.i], 'snappy') : 0;
      const flipIn = c.i === 0 ? (1 - sp(t, K.b2, 'card')) * Math.PI : 0;
      c.whole.visible = vis && !br; c.whole.position.set(x, y, z); c.whole.rotation.set(0, flipIn, rz); c.whole.scale.setScalar(sc);
      if (c.halves) c.halves.forEach((hg, k) => { const s = k ? 1 : -1; hg.visible = vis && br > 0; hg.position.set(x + s * 0.12 * br, y - 0.07 * br * (s > 0 ? 1 : 0.2), z + 0.06 * br); hg.rotation.set(0, s * 0.2 * br, rz - s * 0.2 * br); hg.scale.setScalar(sc); });
    });
    // funding
    const inK = sp(t, K.l6, 'card'), drop = sp(t, K.crash, 'card'), out = ease(t, K.frost1 - 0.25, 0.35);
    fund.visible = t >= K.l6 && out < 1; fund.scale.setScalar(Math.max(0.001, inK * (1 - out)));
    bars.forEach(({ b, h }, i) => { const hh = h * (1 - 0.86 * sp(t, K.crash + i * 0.07, 'snappy')); b.scale.y = Math.max(0.05, hh); b.position.y = hh / 2; });
    arrow.position.y = 2.35 - drop * 1.45;
    // snow
    flakes.visible = t >= K.frost1;
    fl.forEach((f, i) => { const u = t - (f.wave ? K.frost2 : K.frost1) - f.d * 0.6; let y = 7.6 - u * f.v; const s = u < 0 ? 0 : f.s * clamp(u * 4); if (y < f.land) y = f.land;
      o.position.set(f.x + (y > f.land ? Math.sin(t * 2 + i) * 0.08 : 0), y, f.z); o.scale.setScalar(Math.max(0.0001, y <= -0.4 ? 0 : s)); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix); });
    flakes.instanceMatrix.needsUpdate = true;
    // neck ring names the jam
    const rk = sp(t, K.rules); ring.visible = t >= K.rules; ring.position.set(0, 3.6, 0); ring.scale.setScalar(lerp(1.8, 1, Math.min(rk, 1.08)));
    ring.userData.plate.scale.setScalar(Math.max(0.001, rk * (1 - ease(t, K.newRule - 0.2, 0.3) + ease(t, K.frost1 - 0.3, 0.3) * 0)));
  };
}
