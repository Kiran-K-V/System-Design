// Compute: the jam turns to pixels and a network; digits jam, GPUs clear them; Transformer; many chips.
import { THREE, group, mesh, std, phys, card, plate, textLine, burst, V, clamp, lerp, rng, pr, sp, ease, EASE } from './kit.js';
import { gpu, chip, gold, neckRing } from './props.js';
import { JAM } from './beat3.js';
import { MOUTH } from './bottle.js';

export default function beat4({ K, scene }) {
  const g = group(scene), R = rng(83), P = V(), o = new THREE.Object3D();
  // network nodes in the body: four layers, bottom (input) to top (output)
  const nodes = [], edges = [];
  [[6, 0.55], [7, 1.3], [6, 2.05], [3, 2.75]].forEach(([n, y], L) => {
    const first = nodes.length;
    for (let i = 0; i < n; i++) nodes.push({ p: V(((i - (n - 1) / 2) / Math.max(n - 1, 1)) * (L === 3 ? 1.3 : 2.75), y, (i % 2 ? 0.35 : -0.25)), L });
    if (L) for (let a = first; a < nodes.length; a++) for (let b = 0; b < first; b++) if (nodes[b].L === L - 1) edges.push([b, a]);
  });
  const violet = 0x8b6cff;
  const nodeMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), std(0xd9ceff, { emissive: violet, emissiveIntensity: 1.1, roughness: 0.3 }), nodes.length); nodeMesh.frustumCulled = false; g.add(nodeMesh);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edges.flatMap(([a, b]) => [...nodes[a].p.toArray(), ...nodes[b].p.toArray()]), 3));
  const eMat = new THREE.LineBasicMaterial({ color: 0xbdaeff, transparent: true, opacity: 0.5, toneMapped: false }); const net = new THREE.LineSegments(eg, eMat); g.add(net);
  const pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 30); pulses.frustumCulled = false; g.add(pulses);
  // pixels: each jam card breaks into squares that fly to the nodes
  const NP = JAM.length * 9;
  const px = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.06), std(0xffffff, { roughness: 0.4, emissive: 0x222222 }), NP); px.frustumCulled = false; g.add(px);
  const pal = ['#f6e3bd', '#c98a4b', '#86b95c', '#bfe3f5', '#fbf1e2', '#8a5428'];
  const pix = Array.from({ length: NP }, (_, i) => { const j = JAM[(i / 9) | 0]; px.setColorAt(i, new THREE.Color(pal[(R() * 6) | 0])); return { from: V(j.x + ((i % 3) - 1) * 0.3, j.y + (((i / 3) | 0) % 3 - 1) * 0.14, j.z + ((((i / 3) | 0) % 3) - 1) * 0.22), to: nodes[i % nodes.length].p, d: R() * 0.35, l: R() - 0.5 }; });
  // trophy
  const trophy = group(g); const au = gold();
  mesh(new THREE.LatheGeometry([[0.001, 0], [0.16, 0], [0.2, 0.08], [0.34, 0.3], [0.44, 0.62], [0.47, 0.86], [0.43, 0.86], [0.39, 0.62], [0.001, 0.3]].map(([r, y]) => new THREE.Vector2(r, y)), 40), au, trophy, 0, 0.55, 0);
  mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.4, 24), au, trophy, 0, 0.38, 0);
  mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 32), au, trophy, 0, 0.15, 0);
  mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.24, 32), std(0x2b2036, { roughness: 0.3 }), trophy, 0, -0.02, 0);
  for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(0.2, 0.045, 12, 32, Math.PI * 1.25), au, trophy, s * 0.47, 1.15, 0); h.rotation.z = s > 0 ? -Math.PI * 0.62 : Math.PI * 0.37; }
  const flash = burst(g, 40, 0xffd870, 91, 0.08);
  // digits that pile up, then stream in lanes
  const faces = '7392518460'.split('').map((d) => { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#f4f0ff'; q.beginPath(); q.roundRect(4, 4, 120, 120, 24); q.fill(); textLine(q, d, 64, 70, 96, '#2a1d63'); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.3, roughness: 0.4 }); });
  const digits = Array.from({ length: 27 }, (_, i) => { const m = mesh(new THREE.BoxGeometry(0.34, 0.34, 0.12), [faces[0], faces[0], faces[0], faces[0], faces[i % 10], faces[i % 10]], g); return { m, i, lane: (i % 3) - 1, row: (i / 3) | 0, jx: (R() - 0.5) * 0.16, jr: (R() - 0.5) * 1.3, jz: (R() - 0.5) * 0.4, sx: (R() - 0.5) * 3 }; });
  const gpus = [-1, 1].map((s) => { const c = gpu(g); c.userData.s = s; return c; });
  const band = mesh(new THREE.TorusGeometry(0.8, 0.07, 12, 64), std(0x3a3f4d, { metalness: 0.8, roughness: 0.3 }), g, 0, 4.3, 0); band.rotation.x = Math.PI / 2;
  const gsparks = burst(g, 30, 0xbfb0ff, 97, 0.08);
  // words of a sentence
  const WORDS = ['The', 'cat', 'sat', 'on', 'the', 'mat'];
  const words = WORDS.map((w, i) => card(g, 1.02, 0.46, { d: 0.14, r: 0.1, edge: 0x8b6cff, face: (q, W, H) => { q.fillStyle = '#efeaff'; q.fillRect(0, 0, W, H); textLine(q, w, W / 2, H * 0.55, H * 0.68, '#21164f', W * 0.9); } }));
  const pairs = []; for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) pairs.push([a, b]);
  const threads = pairs.map(() => mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 6), new THREE.MeshBasicMaterial({ color: 0xd9ccff, toneMapped: false }), g));
  const chips = Array.from({ length: 12 }, (_, i) => chip(g));
  const lanes = Array.from({ length: 18 }, (_, i) => card(g, 0.54, 0.44, { d: 0.1, r: 0.07, edge: 0xb9a8ff, face: (q, W, H) => { q.fillStyle = '#efeaff'; q.fillRect(0, 0, W, H); textLine(q, WORDS[i % 6], W / 2, H * 0.56, H * 0.66, '#21164f', W * 0.9); } }));
  const core = mesh(new THREE.IcosahedronGeometry(0.62, 2), std(0xcfc0ff, { emissive: violet, emissiveIntensity: 1.3, roughness: 0.2, flatShading: true }), g, 0, 1.6, 0);
  const cage = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.84, 1)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); g.add(cage);
  const ring = neckRing(g, violet, '#a794ff', 'COMPUTE', 1.75);
  const up = V(0, 1, 0), A = V(), B = V(), D = V();

  return (t, st) => {
    g.visible = t >= K.b4 - 0.02 && t < K.b5 + 0.25; if (!g.visible) return;
    const leave = ease(t, K.b5 - 0.1, 0.35);
    st.netMorph = ease(t, K.b4 + 0.2, 0.9) * (1 - ease(t, K.b5 - 0.05, 0.5));
    // pixel match cut
    px.visible = t < K.b4 + 1.9;
    pix.forEach((p, i) => { const burstK = EASE.premium(pr(t, K.b4, 0.35)), u = EASE.move(pr(t, K.b4 + 0.3 + p.d, 0.95));
      P.copy(p.from); P.x *= 1 + burstK * 0.6; P.x += p.l * burstK * 0.5; P.lerp(p.to, u); P.x += Math.sin(u * Math.PI) * p.l * 2.4;
      o.position.copy(P); o.rotation.set(u * p.l * 6, u * p.d * 8, u * 3); o.scale.setScalar(Math.max(0.001, (1 - 0.55 * u) * (1 - pr(t, K.b4 + 1.45, 0.4)))); o.updateMatrix(); px.setMatrixAt(i, o.matrix); });
    px.instanceMatrix.needsUpdate = true;
    // network
    const born = K.nodes, big = ease(t, K.swell, 1.6);
    nodes.forEach((n, i) => { const k = sp(t, born + n.L * 0.16 + (i % 7) * 0.02); o.position.copy(n.p); o.rotation.set(0, 0, 0); o.scale.setScalar(Math.max(0.0001, k * 0.13 * (1 + 0.25 * Math.max(0, Math.sin(t * 4 - n.L * 1.4))) * (1 - big * 0.45) * (1 - leave))); o.updateMatrix(); nodeMesh.setMatrixAt(i, o.matrix); });
    nodeMesh.instanceMatrix.needsUpdate = true;
    net.visible = t >= born + 0.2 && leave < 0.6; eg.setDrawRange(0, Math.floor(ease(t, born + 0.2, 1.0) * edges.length) * 2); eMat.opacity = 0.55 - big * 0.25;
    pulses.visible = t >= born + 1 && leave < 0.5;
    for (let i = 0; i < 30; i++) { const e = edges[(i * 7) % edges.length], u = (((t * (0.8 + (i % 4) * 0.15) + i * 0.137) % 1) + 1) % 1; o.position.lerpVectors(nodes[e[0]].p, nodes[e[1]].p, u); o.scale.setScalar(1); o.updateMatrix(); pulses.setMatrixAt(i, o.matrix); }
    pulses.instanceMatrix.needsUpdate = true;
    // trophy rises through the neck, then sweeps the photos away
    const tr = sp(t, K.trophy - 0.25, 'heavy'), trOut = ease(t, K.sums - 0.35, 0.45);
    trophy.visible = t >= K.trophy - 0.25 && trOut < 1;
    trophy.position.set(trOut * 4.5, lerp(3.2, MOUTH + 0.3, tr) + trOut * 1.2, 0.05); trophy.scale.setScalar(lerp(0.85, 1.25, ease(t, K.sweep - 0.3, 0.6)) * (1 - trOut * 0.6)); trophy.rotation.y = 0.5 * Math.sin((t - K.trophy) * 2.4) + (1 - tr) * 4;
    flash(t, K.sweep, V(0, MOUTH + 1.6, 0.4), 4, 0.9);
    // digits rain into the neck and jam; GPUs clamp; three lanes stream out
    const go = EASE.move(pr(t, K.lanes - 0.15, 0.6));
    digits.forEach((d) => {
      const at = K.sums - 0.2 + d.i * 0.052, u = pr(t, at, 0.5); d.m.visible = t >= at && t < K.y2017 + 0.1;
      const jx = d.lane * 0.36 + d.jx, jy = 3.68 + d.row * 0.3;
      const cyc = ((((d.row / 9 + (t - K.lanes) * 0.55) % 1) + 1) % 1);
      const lx = d.lane * 0.34, ly = 3.4 + cyc * 3.8;
      d.m.position.set(lerp(lerp(d.sx, jx, EASE.premium(u)), lx, go), lerp(lerp(8.4, jy, u * u), ly, go), lerp(d.jz, 0.1, go));
      d.m.rotation.set(0, (1 - u) * 3, d.jr * (1 - go) * u + (1 - u) * 2);
      d.m.scale.setScalar(Math.max(0.001, (go > 0.5 ? clamp(Math.min(cyc * 6, (1 - cyc) * 4)) * 0.9 : 1) * (1 - ease(t, K.y2017 - 0.4, 0.4))));
    });
    // GPU collar: clamps at "GPU", leaves for the word scene, returns to split into chips
    const inK = sp(t, K.gpu - 0.18, 'snappy'), away = ease(t, K.y2017 - 0.15, 0.45) * (1 - ease(t, K.shoot - 1.4, 0.45)), split = sp(t, K.split, 'card');
    gpus.forEach((c) => { const s = c.userData.s; c.visible = t >= K.gpu - 0.18 && t < K.split + 0.12 && away < 0.9; c.position.set(s * (lerp(5.2, 1.52, inK) + away * 3.6), 4.3, 0.15); c.rotation.set(0, -s * 0.22, 0); c.scale.x = 1; c.userData.spin((t - K.gpu) * 14 * s); });
    band.visible = t >= K.gpu && t < K.y2017;
    gsparks(t, K.gpu, V(0, 4.3, 0.9), 2.8, 0.7);
    chips.forEach((c, i) => {
      c.visible = t >= K.split + 0.08 && leave < 1;
      const a = (i / 12) * Math.PI * 2 + (t - K.split) * 0.7, tight = ease(t, K.compute, 0.35);
      const rad = lerp(2.25, 1.3, tight), y = 4.35 + Math.sin(a * 2 + i) * 0.55 * (1 - tight) + (i % 3 - 1) * 0.28;
      c.position.set(lerp(i % 2 ? 1.5 : -1.5, Math.cos(a) * rad, split), lerp(4.3, y, split), lerp(0.2, Math.sin(a) * rad, split));
      c.rotation.set(0.15, -a + Math.PI / 2 > 0 ? Math.sin(a) * 0.3 : 0.3 * Math.sin(a), Math.sin(t * 2 + i) * 0.2); c.scale.setScalar(Math.max(0.001, 1.25 * Math.min(split, 1.1) * (1 - leave)));
    });
    // the word queue, the ring of attention, then the chat bar takes one block over
    const lift = (i) => EASE.move(pr(t, K.lift - 0.15 + i * 0.06, 0.6));
    const gather = ease(t, K.split - 0.1, 0.5);
    words.forEach((w, i) => {
      const a = Math.PI / 2 - (i / 6) * Math.PI * 2, u = lift(i), inQ = sp(t, K.y2017 + 0.15 + i * 0.09, 'card');
      const push = Math.sin(clamp((t - K.transformer) * 3) * Math.PI) * 0.12;
      const qy = 3.78 + (5 - i) * 0.5;
      w.visible = t >= K.y2017 + 0.15 + i * 0.09 && gather < 1;
      w.position.set(Math.cos(a) * 1.75 * u, lerp(qy + (1 - Math.min(inQ, 1)) * 3 + push * (i % 2 ? 1 : -1), 6.35 + Math.sin(a) * 1.6, u), lerp(0.1, 0.5, u) + Math.sin(u * Math.PI) * 0.8);
      w.position.y = lerp(w.position.y, 1.6, gather); w.position.x *= 1 - gather;
      w.scale.setScalar((1 - gather * 0.8) * (1 + 0.18 * Math.sin(pr(t, K.look + i * 0.07, 0.35) * Math.PI))); w.rotation.z = (1 - u) * 0.06 * (i % 2 ? 1 : -1);
    });
    pairs.forEach(([a, b], i) => {
      const u = EASE.premium(pr(t, K.threads - 0.1 + i * 0.045, 0.4)), m = threads[i]; m.visible = u > 0 && gather < 0.3; if (!m.visible) return;
      A.copy(words[a].position); B.copy(words[b].position); A.z -= 0.12; B.z -= 0.12; D.subVectors(B, A); const len = D.length();
      m.position.copy(A).addScaledVector(D, u / 2); m.scale.set(1 + 1.2 * Math.max(0, Math.sin(t * 5 - i)), len * u, 1); m.quaternion.setFromUnitVectors(up, D.normalize());
    });
    // side by side through the neck
    lanes.forEach((c, i) => {
      const lane = (i % 3) - 1, u = ((((i / 18) * 3 + (t - K.shoot) * 0.9) % 1) + 1) % 1; c.visible = t >= K.shoot - 0.1 && t < K.compute + 0.2 && leave < 0.5;
      c.position.set(lane * 0.56, 2.9 + u * 4.3, 0.95); c.scale.setScalar(Math.max(0.001, clamp(Math.min(u * 8, (1 - u) * 5)) * (1 - ease(t, K.compute - 0.1, 0.3))));
    });
    // the model grows in the body
    const grow = sp(t, K.swell, 'heavy');
    core.visible = cage.visible = t >= K.net + 0.1 && leave < 1;
    const cs = (0.45 + 0.95 * grow) * ease(t, K.net + 0.1, 0.5) * (1 - leave) * (1 + 0.04 * Math.sin(t * 6));
    core.scale.setScalar(Math.max(0.001, cs)); cage.scale.copy(core.scale); core.position.y = cage.position.y = 1.55; core.rotation.set(t * 0.4, t * 0.6, 0); cage.rotation.set(-t * 0.3, -t * 0.45, 0);
    const rk = sp(t, K.compute); ring.visible = t >= K.compute && leave < 1; ring.position.y = 3.6; ring.scale.setScalar(Math.max(0.001, lerp(1.9, 1, Math.min(rk, 1.08)) * (1 - leave)));
  };
}
