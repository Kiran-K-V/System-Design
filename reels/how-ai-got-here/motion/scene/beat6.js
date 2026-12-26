// Reliability: an arm does the work; a 20-step chain snags; one step breaks for good; checks clamp on.
import { THREE, group, mesh, std, phys, metal, card, plate, textLine, makeHand, burst, slabGeo, RB, V, clamp, lerp, rng, pr, sp, ease, EASE } from './kit.js';
import { neckRing } from './props.js';
import { orderBox, BOX_HOME } from './beat5.js';
import { MOUTH } from './bottle.js';

export function checklist(parent) {
  const g = group(parent);
  card(g, 1.25, 1.62, { d: 0.1, edge: 0x8b5a32, face: (q, W, H) => { q.fillStyle = '#fffdf7'; q.fillRect(0, 0, W, H); textLine(q, 'EVALS', W / 2, H * 0.14, H * 0.13, '#14100c'); [0.36, 0.56, 0.76].forEach((y) => { q.strokeStyle = '#14803e'; q.lineWidth = 14; q.lineCap = 'round'; q.beginPath(); q.moveTo(W * 0.12, H * y); q.lineTo(W * 0.19, H * (y + 0.05)); q.lineTo(W * 0.3, H * (y - 0.06)); q.stroke(); q.fillStyle = '#6f685e'; q.fillRect(W * 0.4, H * y - 9, W * 0.46, 18); }); } });
  mesh(RB(0.5, 0.18, 0.18, 0.05), metal(0xd6dae2, 0.25), g, 0, 0.82, 0.04);
  return g;
}
export default function beat6({ K, scene }) {
  const g = group(scene), o = V();
  // two-link robot arm, shoulder in the mouth, solved in closed form
  const arm = group(g, 0, 0, 0.45), steel = std(0xe9edf3, { metalness: 0.55, roughness: 0.3 }), orange = std(0xff7a45, { roughness: 0.35, metalness: 0.2 }), dk = std(0x2e333d, { metalness: 0.7, roughness: 0.35 });
  const S = V(0, 5.05, 0), L1 = 1.55, L2 = 1.45;
  const joint = (r, z = 0.36) => { const j = group(arm); mesh(new THREE.CylinderGeometry(r, r, z, 32), dk, j).rotation.x = Math.PI / 2; mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, z + 0.08, 24), orange, j).rotation.x = Math.PI / 2; return j; };
  const link = (len, w) => { const l = group(arm); mesh(slabGeo(len, w, 0.26, w / 2, 0.05), steel, l, len / 2, 0, 0); mesh(slabGeo(len * 0.55, w * 0.34, 0.29, w * 0.16, 0.02), orange, l, len / 2, 0, 0); return l; };
  const l1 = link(L1, 0.42), l2 = link(L2, 0.34), j0 = joint(0.3), j1 = joint(0.25), j2 = joint(0.2);
  const base = mesh(new THREE.CylinderGeometry(0.46, 0.55, 0.34, 40), dk, arm, 0, 4.85, 0);
  mesh(new THREE.CylinderGeometry(0.13, 0.17, 1.2, 24), steel, arm, 0, 4.2, -0.02); mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 32), orange, arm, 0, 3.66, -0.02);
  const wrist = group(arm); mesh(RB(0.42, 0.2, 0.34, 0.06), dk, wrist, 0, 0, 0);
  const fingers = [-1, 1].map((s) => { const f = group(wrist, s * 0.17, -0.08, 0); mesh(RB(0.09, 0.34, 0.2, 0.035), steel, f, 0, -0.15, 0); mesh(RB(0.16, 0.08, 0.2, 0.03), orange, f, -s * 0.05, -0.32, 0); return f; });
  const head = group(wrist, 0, -0.3, 0); mesh(RB(0.62, 0.22, 0.4, 0.07), orange, head, 0, -0.08, 0); mesh(RB(0.66, 0.08, 0.44, 0.03), std(0x8a1f08), head, 0, -0.22, 0);
  function pose(tx, ty, open) {
    let dx = tx - S.x, dy = ty - S.y, d = clamp(Math.hypot(dx, dy), 0.35, L1 + L2 - 0.02);
    const base_ = Math.atan2(dy, dx), a = base_ + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const ex = S.x + Math.cos(a) * L1, ey = S.y + Math.sin(a) * L1, wx = S.x + Math.cos(base_) * d, wy = S.y + Math.sin(base_) * d;
    l1.position.set(S.x, S.y, 0); l1.rotation.z = a; l2.position.set(ex, ey, 0.05); l2.rotation.z = Math.atan2(wy - ey, wx - ex);
    j0.position.copy(S); j1.position.set(ex, ey, 0.03); j2.position.set(wx, wy, 0.05); wrist.position.set(wx, wy - 0.12, 0.05);
    fingers.forEach((f, i) => { const s = i ? 1 : -1; f.position.x = s * (0.14 + open * 0.2); });
  }
  const box = orderBox(g);
  const fold = card(g, 1.25, 0.72, { d: 0.1, r: 0.22, edge: 0xa6f2c4, face: (q, W, H) => { q.fillStyle = '#a6f2c4'; q.fillRect(0, 0, W, H); } });
  const stampFx = burst(g, 26, 0xffa06a, 111, 0.08);

  // twenty numbered steps threading up through the neck
  const curve = new THREE.CatmullRomCurve3([V(-1.3, 0.7, 0.5), V(0.9, 1.2, 0.6), V(1.1, 2.3, 0.2), V(-0.5, 2.9, 0.4), V(0, 3.7, 0.3), V(0, 5.1, 0.3), V(0.15, 6.0, 0.4), V(1.8, 6.5, 0.4), V(2.1, 7.2, 0.4), V(0.6, 7.7, 0.4), V(-1.6, 7.5, 0.4)], false, 'catmullrom', 0.5);
  const BROKEN = 12, bad = [6, 12, 16];
  const steps = Array.from({ length: 20 }, (_, i) => {
    const s = group(g);
    const c = card(s, 0.48, 0.48, { d: 0.14, r: 0.24, edge: 0xffffff, face: (q, W, H) => { q.fillStyle = '#ffffff'; q.fillRect(0, 0, W, H); textLine(q, String(i + 1), W / 2, H * 0.55, H * (i > 8 ? 0.54 : 0.62), '#14100c'); } });
    c.children[0].material = std(0xffffff, { roughness: 0.3, emissive: 0x000000 }); c.userData.front.mesh.material = c.userData.front.mesh.material.clone();
    return { s, edge: c.children[0].material, face: c.userData.front.mesh.material };
  });
  const links = Array.from({ length: 19 }, () => mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), metal(0xc9ced8, 0.3), g));
  const shards = burst(g, 44, 0xff4d4f, 113, 0.13);
  const counter = card(g, 1.45, 0.95, { d: 0.12, face: (q, W, H) => { q.fillStyle = '#fffaf0'; q.fillRect(0, 0, W, H); } });
  const ct = counter.userData.front.tex; let lastN = -1;
  const setN = (n) => { if (n === lastN) return; lastN = n; const q = ct.g, W = ct.c.width, H = ct.c.height; q.fillStyle = '#fffaf0'; q.fillRect(0, 0, W, H); q.fillStyle = '#ff7a45'; q.fillRect(0, 0, W, H * 0.32); textLine(q, 'STEP', W / 2, H * 0.17, H * 0.22, '#2a1005'); textLine(q, n + ' / 20', W / 2, H * 0.67, H * 0.44, '#14100c', W * 0.9); ct.tx.needsUpdate = true; };

  // checks
  const list = checklist(g);
  const rails = [-1, 1].map((s) => { const r = group(g); const m = std(0xffc23d, { metalness: 0.6, roughness: 0.3 });
    for (const x of [0, s * 0.3]) mesh(new THREE.CylinderGeometry(0.075, 0.075, 2.3, 20), m, r, x, 0, 0);
    for (const y of [-0.8, 0, 0.8]) mesh(RB(0.42, 0.12, 0.16, 0.04), dk, r, s * 0.15, y, 0);
    r.userData.s = s; return r; });
  const hand = makeHand(g);
  const tool = group(hand, -0.28, -0.82, 0.05); mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.34, 20), std(0x6b4326, { roughness: 0.4 }), tool, 0, -0.05, 0); mesh(RB(0.72, 0.22, 0.4, 0.06), std(0x14803e), tool, 0, -0.3, 0);
  const approved = card(g, 1.35, 0.42, { d: 0.05, r: 0.08, edge: 0x14803e, face: (q, W, H) => { q.fillStyle = '#eafff1'; q.fillRect(0, 0, W, H); q.strokeStyle = '#14803e'; q.lineWidth = 9; q.strokeRect(7, 7, W - 14, H - 14); textLine(q, 'APPROVED', W / 2, H * 0.55, H * 0.6, '#0d6a32', W * 0.88); } });
  const ring = neckRing(g, 0xff7a45, '#ff7a45', 'RELIABILITY', 2.05);
  const up = V(0, 1, 0), D = V(), WHITE = new THREE.Color(0xffffff), RED = new THREE.Color(0xff3b3d), GREEN = new THREE.Color(0x52e08a), col = new THREE.Color();

  return (t) => {
    g.visible = t >= K.b6 - 0.08 && t < K.b7 + 0.3; if (!g.visible) return;
    const armOut = ease(t, K.chain - 0.2, 0.45), leave = ease(t, K.b7 - 0.1, 0.35);
    // match cut: the reply bubble folds into the arm
    const f = pr(t, K.b6 - 0.08, K.arm - K.b6 + 0.25); fold.visible = f < 1; fold.position.set(0, MOUTH + lerp(1.3, 0.1, EASE.move(f)), 0.5); fold.rotation.set(0, f * Math.PI * 1.5, f * 0.8); fold.scale.set(1.35 * (1 - f * 0.8), 1.35 * (1 - f * f) + 0.001, 1);
    // reach, grab, lift, stamp
    const unfold = sp(t, K.arm - 0.15, 'card'), reach = EASE.move(pr(t, K.arm + 0.1, K.grab - K.arm - 0.1)), lift = EASE.move(pr(t, K.grab + 0.08, 0.55));
    const park = V(1.75, 6.05, 0.45);
    const bx = lerp(BOX_HOME.x, park.x, lift), by = lerp(BOX_HOME.y, park.y, lift) + Math.sin(lift * Math.PI) * 0.35;
    const rise = EASE.move(pr(t, K.grab + 0.72, 0.3)), press = t < K.stamp ? EASE.exit(pr(t, K.stamp - 0.22, 0.22)) : 1 - EASE.premium(pr(t, K.stamp + 0.18, 0.35));
    let tx = lerp(0.3, 1.0, Math.min(unfold, 1)), ty = lerp(5.1, 6.7, Math.min(unfold, 1));
    tx = lerp(tx, bx, reach); ty = lerp(ty, by + 1.0, reach);
    ty += rise * 0.75 - press * 0.95; tx -= rise * 0.05;
    const hold = t >= K.grab && t < K.grab + 0.7;
    pose(tx, ty, hold ? 0.95 : 1 - 0.6 * rise);
    head.visible = t >= K.grab + 0.7; fingers.forEach((q) => (q.visible = !head.visible));
    arm.visible = t >= K.arm - 0.15 && armOut < 0.75; arm.position.y = -(1 - Math.min(unfold, 1.03)) * 2.2 - armOut * 3; arm.scale.z = 1;
    const gone = ease(t, K.chain - 0.25, 0.45);
    box.visible = gone < 1; box.position.set(bx + gone * 3.5, by - (t >= K.stamp ? Math.sin(clamp((t - K.stamp) / 0.3) * Math.PI) * 0.14 : 0), 0.45); box.rotation.set(0.12, -0.2, 0); box.scale.setScalar(1.12);
    box.userData.lid.rotation.x = -2.0 * sp(t, K.grab + 0.55, 'card') * (1 - ease(t, K.stamp - 0.32, 0.2));
    box.userData.done.visible = t >= K.stamp; box.userData.done.scale.setScalar(1 + 0.6 * (1 - Math.min(1, sp(t, K.stamp, 'snappy'))));
    stampFx(t, K.stamp, V(park.x, park.y + 0.2, 1.1), 2.6, 0.6);
    // chain: draws in step by step, stutters, snags, loses one step, then runs clean
    const growN = 20 * pr(t, K.chain - 0.05, K.red - K.chain + 0.25);
    const snag = ease(t, K.snag, 0.12) * (1 - ease(t, K.pass, 0.3)), run = ease(t, K.pass, 1.2, EASE.move);
    const broke = t >= K.irreversible;
    steps.forEach((st, i) => {
      const born = sp(t, K.chain - 0.05 + (i / 20) * (K.red - K.chain + 0.25));
      const u = i / 19; curve.getPointAt(clamp(u + Math.sin(run * Math.PI) * 0.03), st.s.position);
      const shake = (snag && i > 7 && i < 15 ? Math.sin(t * 34 + i) * 0.06 * snag * Math.exp(-(t - K.snag) * 1.6) : 0);
      st.s.position.x += shake - (i === 9 || i === 10 ? 0.28 * snag : 0); st.s.position.y += shake * 0.5 + Math.max(0, Math.sin((t - K.pass) * 9 - i * 0.55)) * 0.12 * run;
      st.s.visible = born > 0 && !(i === BROKEN && broke) && leave < 1; st.s.scale.setScalar(Math.max(0.001, Math.min(born, 1.2) * (1 - leave)));
      const flick = bad.includes(i) && t >= K.red + bad.indexOf(i) * 0.16 ? (Math.sin(t * 17 + i * 2) > -0.35 ? 1 : 0.25) : 0;
      const ok = clamp((t - K.pass) * 16 - i * 0.6);
      col.copy(WHITE).lerp(RED, i === BROKEN ? Math.max(flick, ease(t, K.irreversible - 0.5, 0.3)) : flick * (1 - ok)).lerp(GREEN, ok);
      st.edge.color.copy(col); st.edge.emissive.copy(col).multiplyScalar(col.r > col.g ? 0.35 * (1 - col.g) : ok * 0.25); st.face.color.copy(col);
    });
    links.forEach((m, i) => { const a = steps[i].s, b = steps[i + 1].s; m.visible = a.visible && b.visible; if (!m.visible) return; D.subVectors(b.position, a.position); const len = D.length(); m.position.copy(a.position).addScaledVector(D, 0.5); m.scale.set(1, len, 1); m.quaternion.setFromUnitVectors(up, D.normalize()); });
    curve.getPointAt(BROKEN / 19, o); shards(t, K.irreversible, o, 3.4, 1.1);
    counter.visible = t >= K.chain && t < K.irreversible - 0.1; setN(Math.max(1, Math.min(20, Math.floor(growN)))); counter.position.set(-2.05, 5.75, 0.6); counter.scale.setScalar(Math.max(0.001, sp(t, K.chain)));
    // checklist, guard rails, human stamp
    const c = sp(t, K.evals - 0.08, 'snappy'); list.visible = t >= K.evals - 0.08 && leave < 1; list.position.set(lerp(-5, -1.75, c), 4.6, 0.75); list.rotation.set(0, 0.25, lerp(0.6, -0.05, c)); list.scale.setScalar(1 - leave);
    rails.forEach((r) => { const s = r.userData.s, k = sp(t, K.rails - 0.08, 'snappy'); r.visible = t >= K.rails - 0.08 && leave < 1; r.position.set(s * lerp(4.5, 0.98, k), 4.75, 0.5); r.scale.setScalar(Math.max(0.001, 1 - leave)); });
    const h = sp(t, K.human - 0.35, 'card'), hit = t < K.human + 0.1 ? EASE.exit(pr(t, K.human - 0.16, 0.26)) : 1 - EASE.premium(pr(t, K.human + 0.25, 0.4));
    hand.visible = t >= K.human - 0.35 && leave < 1; hand.scale.setScalar(Math.max(0.001, 0.72 * (1 - leave))); hand.rotation.z = -0.22;
    hand.position.set(lerp(4.6, 1.95, Math.min(h, 1.05)) + 0.1, lerp(7.8, 6.0, Math.min(h, 1.05)) - hit * 0.55, 1.15);
    approved.visible = t >= K.human + 0.1 && leave < 1; approved.position.set(1.75, 4.05, 1.25); approved.rotation.z = -0.1; approved.scale.setScalar(Math.max(0.001, (1 + 0.5 * (1 - Math.min(1, sp(t, K.human + 0.1, 'snappy')))) * (1 - leave)));
    const rk = sp(t, K.pass); ring.visible = t >= K.pass - 0.01 && leave < 1; ring.position.y = 3.55; ring.scale.setScalar(Math.max(0.001, lerp(1.9, 1, Math.min(rk, 1.08))));
    ring.userData.plate.visible = leave < 0.3;
  };
}
