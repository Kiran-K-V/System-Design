// Close: five plugs replay, five rings stack, then collapse into the neck under one spotlight; the strip returns.
import { THREE, group, mesh, std, phys, metal, card, plate, textLine, photoFace, burst, V, clamp, lerp, pr, sp, ease, EASE } from './kit.js';
import { ruleFace, gpu } from './props.js';
import { checklist } from './beat6.js';
import { makeFeed } from './beat1.js';
import { MOUTH } from './bottle.js';

export default function beat7({ K, scene }) {
  const g = group(scene);
  const defs = [['RULES', 0xf7ad2e, '#f7ad2e'], ['DATA', 0x43d18a, '#43d18a'], ['COMPUTE', 0x8b6cff, '#a794ff'], ['CONTEXT', 0x22c3e6, '#22c3e6'], ['RELIABILITY', 0xff7a45, '#ff7a45']];
  const rings = defs.map(([word, color, hex], i) => {
    const r = group(g); const tor = mesh(new THREE.TorusGeometry(0.9, 0.095, 16, 80), std(color, { emissive: color, emissiveIntensity: 0.55, roughness: 0.2 }), r); tor.rotation.x = Math.PI / 2;
    const side = i % 2 ? -1 : 1, p = plate(r, word, word.length > 7 ? 1.85 : 1.5, 0.46, hex); p.position.set(side * 1.95, 0, 0.2);
    const stem = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), std(color), r, side * 0.99, 0, 0.1); stem.rotation.z = Math.PI / 2;
    return { r, p, stem, side };
  });
  // one small plug per wave, shown in the neck as its ring is born
  const plugs = defs.map(() => group(g, 0, 4.35, 0.15));
  [0, 1, 2].forEach((i) => { const c = card(plugs[0], 1.15, 0.42, { d: 0.1, edge: 0xd99a2b, face: ruleFace(i) }); c.position.set((i - 1) * 0.06, (i - 1) * 0.42, i * 0.04); c.rotation.z = (i - 1) * 0.22; });
  [0, 1, 3].forEach((v, i) => { const c = card(plugs[1], 0.95, 1.1, { face: photoFace(v) }); c.position.set((i - 1) * 0.14, (i - 1) * 0.3, i * 0.08); c.rotation.set(-0.3, 0, (i - 1) * 0.45); });
  const gp = gpu(plugs[2]); gp.scale.setScalar(0.95); gp.position.z = 0.6;
  card(plugs[3], 1.0, 1.26, { d: 0.08, face: (q, W, H) => { q.fillStyle = '#fffcf2'; q.fillRect(0, 0, W, H); q.fillStyle = '#22c3e6'; q.fillRect(0, 0, W, H * 0.2); textLine(q, 'ORDER', W / 2, H * 0.105, H * 0.12, '#04222a'); textLine(q, 'today', W / 2, H * 0.33, H * 0.15, '#14100c'); q.fillStyle = '#5d574e'; [0.5, 0.61, 0.72, 0.83].forEach((y) => q.fillRect(W * 0.14, H * y, W * 0.62, 13)); } }).position.z = 0.6;
  const cl = checklist(plugs[4]); cl.scale.setScalar(0.85); cl.position.z = 0.7;
  const pops = defs.map(([, color], i) => burst(g, 18, color, 121 + i, 0.07));
  // magnifier that locks on the neck
  const mag = group(g);
  const rim = mesh(new THREE.TorusGeometry(1.42, 0.13, 20, 96), metal(0xf0d9a0, 0.22), mag); rim.castShadow = false;
  const glassDisc = new THREE.Mesh(new THREE.CircleGeometry(1.4, 64), new THREE.MeshBasicMaterial({ color: 0xfff2cc, transparent: true, opacity: 0.07, depthWrite: false })); glassDisc.renderOrder = 25; mag.add(glassDisc);
  const handle = group(mag); handle.rotation.z = Math.PI * 0.25; mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 24), metal(0xf0d9a0, 0.22), handle, 0, -1.68, 0); mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.0, 24), std(0x3a2618, { roughness: 0.4 }), handle, 0, -2.3, 0);
  const tag = plate(g, 'BOTTLENECK', 2.4, 0.52, '#ffe3a3');
  const feed = makeFeed(g);

  return (t) => {
    g.visible = t >= K.b7 - 0.05; if (!g.visible) return;
    const col = EASE.move(pr(t, K.collapse, 0.9));
    rings.forEach(({ r, p, stem, side }, i) => {
      const at = i === 0 ? K.b7 : K.ring[i], k = sp(t, at, 'card'), born = sp(t, K.ring[i]);
      r.visible = t >= at;
      // the first one is the clamp ring lifting off the neck
      const stackY = 5.62 + i * 0.56, fromY = i === 0 ? 3.55 : 4.3;
      const y = lerp(fromY, stackY, Math.min(k, 1.06));
      const neckY = 3.72 + i * 0.29;
      const c = clamp(col * 1.35 - (4 - i) * 0.08);
      r.position.set(0, lerp(y, neckY, c) + Math.sin(t * 1.8 + i) * 0.035 * (1 - c), 0);
      const s = lerp(i === 0 ? 0.96 : Math.min(k, 1.1), 0.98, c); r.scale.setScalar(Math.max(0.001, s));
      r.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.025 * (1 - c);
      const lab = Math.min(born, 1.1) * (1 - ease(t, K.collapse - 0.05, 0.3));
      p.visible = stem.visible = lab > 0.01; p.scale.setScalar(Math.max(0.001, lab));
    });
    plugs.forEach((p, i) => {
      const at = K.ring[i] - 0.06, next = i < 4 ? K.ring[i + 1] - 0.08 : K.moved - 0.05, out = ease(t, next, 0.14);
      p.visible = t >= at && out < 1; const k = sp(t, at, 'snappy'); p.scale.setScalar(Math.max(0.001, Math.min(k, 1.15) * (1 - out))); p.rotation.y = (1 - Math.min(k, 1)) * 2.4;
    });
    gp.userData.spin(t * 14);
    K.ring.forEach((at, i) => { if (t >= at && t < at + 0.55) pops[i](t, at, V(0, 4.4, 1.2), 2.4, 0.55); else if (i === 0 && (t < K.ring[0] || t > K.ring[4] + 0.6)) pops.forEach((f) => f(t, 1e9, V(), 1, 1)); });
    // lock on
    const l = sp(t, K.lock - 0.3, 'card'); mag.visible = t >= K.lock - 0.3;
    mag.position.set(lerp(3.8, 0, Math.min(l, 1.04)), lerp(7.2, 4.33, Math.min(l, 1.04)), 1.35); mag.scale.setScalar(lerp(1.35, 0.93, Math.min(l, 1.04)) * (1 + 0.015 * Math.sin(t * 3))); mag.rotation.z = (1 - Math.min(l, 1)) * -0.8;
    const tk = sp(t, K.lock + 0.1); tag.visible = t >= K.lock + 0.1; tag.position.set(-0.05, 2.38, 2.3); tag.scale.setScalar(Math.max(0.001, Math.min(tk, 1.1)));
    // the strip comes back to the mouth, ready to loop to line 1
    const fk = EASE.premium(pr(t, K.loop - 0.1, 0.9)); feed.group.visible = fk > 0; feed.set(fk, t);
  };
}
