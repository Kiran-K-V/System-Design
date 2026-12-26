// Hook: a prompt strip that grows to 200 lines, knots, and jams the neck; folds harden.
import { THREE, group, mesh, std, ctex, card, plate, ribbonGeo, burst, V, clamp, lerp, rng, pr, sp, ease, EASE, textLine } from './kit.js';
import { MOUTH } from './bottle.js';

export function paperMaterial() {
  const RULES = ['1. be concise', '2. never guess', '3. reply in JSON', '4. be detailed', '5. no lists', '6. use lists', '7. be polite', '8. no apologies'];
  const lineTex = ctex(1024, 256, (q) => { q.fillStyle = '#fbf6e9'; q.fillRect(0, 0, 1024, 256); for (let i = 0; i < 8; i++) { q.save(); q.translate(64 + i * 128, 128); q.rotate(-Math.PI / 2); textLine(q, RULES[i], -112, 0, 34, '#3f3831', 232, 'left'); q.restore(); q.fillStyle = 'rgba(90,70,50,.22)'; q.fillRect(i * 128, 14, 3, 228); } });
  lineTex.tx.wrapS = THREE.RepeatWrapping; lineTex.tx.repeat.set(0.36, -1); lineTex.tx.offset.y = 1;
  const paper = std(0xffffff, { map: lineTex.tx, side: THREE.DoubleSide, roughness: 0.75, emissive: 0xffffff, emissiveMap: lineTex.tx, emissiveIntensity: 0.14 });
  return { lineTex, paper };
}
// the strip that feeds the mouth, with its roll (also used to close the loop in beat 7)
export function makeFeed(parent, lineTex, paper) {
  if (!paper) ({ lineTex, paper } = paperMaterial());
  const g = group(parent);
  // the feed: from a roll up and to the right, down into the mouth
  const feedPts = [V(2.5, 5.9, -0.2), V(1.75, 6.15, 0.3), V(0.85, 6.02, 0.55), V(0.22, 5.65, 0.35), V(0.0, 5.15, 0.1), V(-0.08, 4.4, 0.1)];
  const feed = mesh(ribbonGeo(feedPts, 0.95, 120), paper, g);
  const roll = group(g, 2.52, 5.52, -0.2);
  const rollBody = mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 40), std(0xf3ecdb, { roughness: 0.8 }), roll); rollBody.rotation.x = Math.PI / 2;
  const core = mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.12, 24), std(0x8a6a48), roll); core.rotation.x = Math.PI / 2;
  const spoke = mesh(new THREE.BoxGeometry(0.62, 0.05, 0.02), std(0xb9ae96), roll, 0, 0, 0.512);

  const set = (k, t) => { const n = Math.floor((1 - k) * 120); feed.geometry.setDrawRange(0, Math.floor(k * 120) * 6); roll.scale.setScalar(Math.max(0.001, Math.min(k * 2, 1))); spoke.rotation.z = -k * 6 - t; lineTex.tx.offset.x = -t * 0.35; };
  return { group: g, feed, roll, spoke, set };
}

export default function beat1({ K, scene }) {
  const g = group(scene);
  const { lineTex, paper } = paperMaterial();
  const { feed, roll, spoke } = makeFeed(g, lineTex, paper);
  // line counter tag on a string
  const tag = group(g, -2.2, 5.35, 0.6);
  const cTex = (q, n, W, H) => { q.fillStyle = '#fffaf0'; q.fillRect(0, 0, W, H); q.fillStyle = '#ff4d4f'; q.fillRect(0, 0, W, H * 0.26); textLine(q, 'LINES', W / 2, H * 0.14, H * 0.18, '#fff'); textLine(q, String(n ?? 24), W / 2, H * 0.64, H * 0.46, '#1b1512', W * 0.9); };
  const counter = card(tag, 1.55, 1.2, { d: 0.12, face: (q, W, H) => cTex(q, 24, W, H) });
  const ct = counter.userData.front.tex, cg = ct.g; let lastN = -1;
  const setCount = (n) => { if (n === lastN) return; lastN = n; cTex(cg, n, ct.c.width, ct.c.height); ct.tx.needsUpdate = true; };
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.7, 0.35, 0), V(1.55, 0.75, -0.2), V(2.3, 0.45, -0.3)]), 24, 0.018, 6), std(0xd8cdb8), tag);

  // accordion folds that fill the neck
  const R = rng(11);
  const folds = Array.from({ length: 9 }, (_, i) => {
    const y = 3.72 + i * 0.145, f = mesh(ribbonGeo([V(-0.62, y + 0.1 * (i % 2 ? 1 : -1), (R() - 0.5) * 0.5), V(-0.2, y - 0.08, 0.25), V(0.2, y + 0.1, -0.1 + R() * 0.3), V(0.62, y - 0.1 * (i % 2 ? 1 : -1), (R() - 0.5) * 0.4)], 0.2, 30, (R() - 0.5) * 2), paper, g);
    f.userData = { y, i }; return f;
  });
  // two fighting lines
  const redMat = std(0xff5a52, { emissive: 0xff2a22, emissiveIntensity: 0.9, side: THREE.DoubleSide, roughness: 0.6 });
  const fighters = [-1, 1].map((s) => { const f = group(g); mesh(ribbonGeo([V(-0.75, 0, 0), V(-0.25, 0.1, 0), V(0.25, -0.08, 0), V(0.75, 0, 0)], 0.2, 24), redMat, f); f.userData.s = s; return f; });
  const sparks = burst(g, 34, 0xffc04a, 3, 0.07), sparks2 = burst(g, 20, 0xff5050, 9, 0.055);
  // the knot: crossed strips, confined to the neck
  const knot = group(g, 0, 4.3, 0);
  const knotMat = paper.clone(), inkRed = new THREE.Color(0xffffff), aged = new THREE.Color(0xe8c264);
  const strips = Array.from({ length: 11 }, (_, i) => {
    const pts = Array.from({ length: 6 }, (_, j) => { const a = R() * 6.28; return V(Math.cos(a) * 0.6 * (0.4 + 0.6 * R()), (j % 2 ? 0.55 : -0.55) * R() + (i - 5) * 0.05, Math.sin(a) * 0.5 * R() + 0.05); });
    return mesh(ribbonGeo(pts, 0.17, 60, R() * 5), knotMat, knot);
  });
  // the big jam word on a neck ring
  const ringG = group(g, 0, 3.72, 0);
  const ring = mesh(new THREE.TorusGeometry(0.86, 0.09, 14, 72), std(0xff4d4f, { emissive: 0xff4d4f, emissiveIntensity: 0.5, roughness: 0.3 }), ringG); ring.rotation.x = Math.PI / 2;
  const word = plate(ringG, 'BOTTLENECK', 2.3, 0.5, '#ff4d4f', '#fff'); word.position.set(0, -0.05, 1.45);

  return (t) => {
    g.visible = t < K.b2 + 0.25; if (!g.visible) return;
    // feed scrolls; counter climbs to 200 on the word
    const k = EASE.move(pr(t, -0.9, K.count200 + 0.9));
    const n = Math.round(lerp(8, 200, k)); setCount(n);
    lineTex.tx.offset.x = -(t * 0.35 + k * 5);
    const gone = ease(t, K.flip - 0.3, 0.7, EASE.move);
    feed.visible = gone < 1; feed.geometry.setDrawRange(Math.floor(gone * 120) * 6, Infinity);
    roll.visible = gone < 0.6;
    roll.scale.setScalar(1 - k * 0.25); spoke.rotation.z = -k * 14 - t;
    const bump = 1 + 0.12 * sp(t, K.count200) - 0.12 * sp(t, K.count200 + 0.18);
    const tagOut = ease(t, K.l2 - 0.25, 0.45);
    tag.visible = tagOut < 1; tag.scale.setScalar(Math.max(0.001, bump * (1 - tagOut))); tag.rotation.z = 0.07 * Math.sin(t * 2.3);
    tag.position.set(-2.2 - tagOut * 1.5, 5.35, 0.6);
    // folds pile up as the count grows, then get pulled tight
    const tug = sp(t, K.tug, 'card'), jam = sp(t, K.jam);
    const hard = ease(t, K.harden, 0.5);
    folds.forEach((f) => {
      const { i } = f.userData; const at = -0.5 + (i / 9) * (K.count200 + 0.5);
      const a = sp(t, at); f.visible = a > 0.01; if (!a) return;
      const bulge = 1 + 0.16 * sp(t, K.count200) * (1 - jam);
      f.scale.set(bulge * Math.min(a, 1.1) * (1 - 0.08 * tug), 1 - 0.3 * tug * (1 - hard), 1);
      f.position.y = tug * (3.95 - f.userData.y) * 0.25 + (1 - Math.min(a, 1)) * 0.5;
    });
    // head-on collision of two red lines
    const hit = K.collide;
    fighters.forEach((f) => {
      const s = f.userData.s, u = EASE.exit(pr(t, K.l2 - 0.1, hit - K.l2 + 0.1));
      f.visible = t >= K.l2 - 0.1 && t < K.flip;
      const rec = sp(t, hit, 'pop');
      f.position.set(s * (lerp(2.6, 0.55, u) - 0.45 * rec), 5.55 + s * 0.06 - rec * (0.75 + s * 0.1), 0.95);
      f.rotation.z = s * (0.15 + rec * 0.6); f.scale.x = 1 - 0.2 * clamp(rec) ;
    });
    sparks(t, hit, V(0, 5.55, 1.05), 3.0, 0.8); sparks2(t, K.knot, V(0, 4.4, 0.9), 2.4, 0.7);
    // the knot builds strip by strip, then yellows
    knot.visible = t >= K.l2;
    strips.forEach((s, i) => { const at = i < 5 ? K.collide + i * 0.09 : K.knot + (i - 5) * 0.09; const a = pr(t, at, 0.45); s.visible = a > 0; s.geometry.setDrawRange(0, Math.floor(EASE.premium(a) * 60) * 6); });
    knotMat.color.copy(inkRed).lerp(aged, ease(t, K.flip, 0.9)); knotMat.emissive.copy(knotMat.color);
    const flipK = sp(t, K.flip, 'heavy');
    knot.rotation.y = flipK * Math.PI * 2 + Math.sin(t * 1.3) * 0.06;
    knot.scale.set(1 - 0.1 * jam, lerp(1, 0.75, tug) * (1 + 0.15 * Math.sin(pr(t, K.harden, 0.4) * Math.PI)), 1 - 0.1 * jam);
    knot.position.y = 4.3 - 0.15 * tug + (1 - Math.min(1, sp(t, K.jam, 'snappy'))) * 0;
    // jam: ring clamps and the word lands
    ringG.visible = t >= K.jam - 0.1;
    ringG.scale.setScalar(t >= K.jam - 0.1 ? lerp(2.2, 1, sp(t, K.jam - 0.1, 'snappy')) : 1);
    word.scale.setScalar(Math.max(0.001, sp(t, K.jam))); word.rotation.y = 0.05 * Math.sin(t * 2);
  };
}
