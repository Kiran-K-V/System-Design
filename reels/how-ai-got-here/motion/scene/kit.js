import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { THREE };
export const M = window.Motion;
export const { clamp, lerp, rng, springAt, EASE } = M;
export const pr = (t, a, d) => clamp((t - a) / d);
export const sp = (t, at, preset = 'pop') => (t >= at ? springAt(t, at, preset) : 0);
export const ease = (t, a, d, e = EASE.move) => e(pr(t, a, d));
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FONT = "'ML','LAT',sans-serif";

export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...o });
export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
export const metal = (color = 0xd9dde6, r = 0.28) => new THREE.MeshStandardMaterial({ color, metalness: 0.9, roughness: r });
export function mesh(geo, mat, parent, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }
export function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
export const RB = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));

export function ctex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const o = { c, g, tx, last: undefined, draw(a) { if (o.last === a && a !== undefined) return; o.last = a; g.clearRect(0, 0, w, h); draw(g, a, w, h); tx.needsUpdate = true; } };
  draw(g, undefined, w, h); return o;
}
export function rrect(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
export function slabGeo(w, h, d, r = 0.08, b = 0.018) { const g = new THREE.ExtrudeGeometry(rrect(w - b * 2, h - b * 2, Math.max(0.01, r - b)), { depth: Math.max(0.005, d - b * 2), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -(d - b * 2) / 2); return g; }

// A bevelled card with a printed face (and optional printed back). draw(g, W, H) paints the face.
export function card(parent, w, h, o = {}) {
  const { d = 0.07, r = 0.09, edge = 0xf2ead8, face, back, px = 300 } = o;
  const g = group(parent);
  mesh(slabGeo(w, h, d, r, Math.min(0.018, d / 3)), std(edge, { roughness: 0.6 }), g);
  const mk = (draw, z, ry) => {
    const W = Math.round(w * px), H = Math.round(h * px);
    const t = ctex(W, H, (q) => { q.beginPath(); q.roundRect(2, 2, W - 4, H - 4, Math.max(2, r * px - 6)); q.clip(); draw(q, W, H); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), new THREE.MeshStandardMaterial({ map: t.tx, roughness: 0.6, transparent: true, emissive: 0xffffff, emissiveMap: t.tx, emissiveIntensity: 0.18 }));
    p.position.z = z; p.rotation.y = ry; p.receiveShadow = true; g.add(p); return { tex: t, mesh: p };
  };
  if (face) g.userData.front = mk(face, d / 2 + 0.004, 0);
  if (back) g.userData.back = mk(back, -d / 2 - 0.004, Math.PI);
  return g;
}
export function textLine(g, text, x, y, size, color, maxW, align = 'center') {
  g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; let s = size; g.font = `700 ${s}px ${FONT}`;
  while (maxW && g.measureText(text).width > maxW && s > 10) { s -= 2; g.font = `700 ${s}px ${FONT}`; }
  g.fillText(text, x, y);
}
// A solid name plate: bevelled slab plus lettering.
export function plate(parent, text, w, h, bg, fg = '#111') {
  return card(parent, w, h, { d: 0.12, r: h * 0.3, edge: bg, face: (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); textLine(g, text, W / 2, H / 2 + H * 0.03, H * 0.62, fg, W * 0.86); } });
}
// Big extruded-looking lettering: stacked layers of the same glyph canvas.
export function bigText(parent, text, color = '#ffffff', side = '#777777') {
  const g = group(parent);
  const probe = document.createElement('canvas').getContext('2d'); probe.font = `700 200px ${FONT}`;
  const W = Math.ceil(probe.measureText(text).width) + 40, H = 260;
  const front = ctex(W, H, (q) => textLine(q, text, W / 2, H / 2 + 8, 200, color));
  const back = ctex(W, H, (q) => textLine(q, text, W / 2, H / 2 + 8, 200, side));
  const h = 1, w = W / H, geo = new THREE.PlaneGeometry(w, h);
  for (let i = 9; i >= 0; i--) {
    const m = new THREE.MeshBasicMaterial({ map: (i ? back : front).tx, transparent: true, alphaTest: 0.35, toneMapped: false });
    const p = new THREE.Mesh(geo, m); p.position.set(i * 0.0035, -i * 0.0045, -i * 0.012); p.renderOrder = -5; g.add(p);
  }
  g.userData = { w, capH: (200 * 0.72) / H };
  return g;
}
// Flat ribbon along points; uv.x runs along the length.
export function ribbonGeo(pts, width, seg = 160, twist = 0) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const pos = [], uv = [], idx = [], len = curve.getLength();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    let side = new THREE.Vector3().crossVectors(tg, new THREE.Vector3(0, 0, 1)); if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().applyAxisAngle(tg, twist * u);
    for (const s of [-1, 1]) { const q = p.clone().addScaledVector(side, (s * width) / 2); pos.push(q.x, q.y, q.z); uv.push(u * len, (s + 1) / 2); }
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.curve = curve; return g;
}
export const tube = (pts, r, seg = 40, radial = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, radial, false);

// Particle burst, closed form.
export function burst(parent, n, color, seed, size = 0.06) {
  const R = rng(seed), dirs = Array.from({ length: n }, () => { const a = R() * Math.PI * 2, e = (R() - 0.3) * 2; return { x: Math.cos(a) * (0.5 + R()), y: e, z: Math.sin(a) * (0.5 + R()) * 0.6, s: 0.5 + R(), r: R() * 6 }; });
  const im = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(size), new THREE.MeshBasicMaterial({ color, toneMapped: false }), n); im.frustumCulled = false; parent.add(im);
  const o = new THREE.Object3D();
  return (t, at, origin, speed = 2.6, life = 0.8) => {
    const u = t - at; im.visible = u >= 0 && u < life; if (!im.visible) return;
    dirs.forEach((d, i) => { const k = 1 - Math.pow(1 - u / life, 2); o.position.set(origin.x + d.x * speed * k * life, origin.y + d.y * speed * k * life - 2 * u * u, origin.z + d.z * speed * k * life); o.rotation.set(d.r + u * 8, d.r, 0); o.scale.setScalar(Math.max(0.001, d.s * (1 - u / life))); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.instanceMatrix.needsUpdate = true;
  };
}

/* ---------- drawings ---------- */
export function drawDog(g, W, H, v) {
  const sky = ['#bfe3f5', '#f6e3bd', '#d7ecd0', '#f4d3d3', '#dcd6f2', '#cdeee8'][v % 6];
  const fur = ['#c98a4b', '#f0e6d8', '#5a4034', '#e2b272', '#9a9aa4', '#2f2b2b'][v % 6];
  const ear = ['#8a5428', '#b07b4f', '#2f1f17', '#b9813f', '#5d5d68', '#141212'][v % 6];
  const muz = v % 6 === 2 || v % 6 === 5 ? '#c9a27c' : '#fbf1e2';
  g.fillStyle = sky; g.fillRect(0, 0, W, H); g.fillStyle = '#86b95c'; g.fillRect(0, H * 0.8, W, H * 0.2);
  const cx = W / 2, cy = H * 0.46, r = Math.min(W, H) * 0.27;
  const el = (x, y, rx, ry, c, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
  el(cx, H * 0.96, r * 1.05, r * 1.15, fur); el(cx, H * 0.98, r * 0.55, r * 0.8, muz);
  if (v % 2 === 0) { el(cx - r * 0.98, cy + r * 0.05, r * 0.36, r * 0.82, ear, 0.35); el(cx + r * 0.98, cy + r * 0.05, r * 0.36, r * 0.82, ear, -0.35); }
  else { for (const s of [-1, 1]) { g.fillStyle = ear; g.beginPath(); g.moveTo(cx + s * r * 0.98, cy - r * 0.15); g.lineTo(cx + s * r * 1.0, cy - r * 1.45); g.lineTo(cx + s * r * 0.2, cy - r * 0.85); g.fill(); g.fillStyle = '#e9a9a0'; g.beginPath(); g.moveTo(cx + s * r * 0.82, cy - r * 0.45); g.lineTo(cx + s * r * 0.87, cy - r * 1.12); g.lineTo(cx + s * r * 0.45, cy - r * 0.8); g.fill(); } }
  el(cx, cy, r, r * 0.98, fur);
  if (v % 3 === 0) el(cx - r * 0.4, cy - r * 0.18, r * 0.34, r * 0.38, ear);
  el(cx, cy + r * 0.42, r * 0.6, r * 0.46, muz);
  for (const s of [-1, 1]) { el(cx + s * r * 0.4, cy - r * 0.16, r * 0.14, r * 0.16, '#1c1410'); el(cx + s * r * 0.4 + r * 0.04, cy - r * 0.21, r * 0.045, r * 0.045, '#fff'); }
  el(cx, cy + r * 0.24, r * 0.22, r * 0.15, '#1c1410');
  g.strokeStyle = '#3a2418'; g.lineWidth = r * 0.06; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy + r * 0.36); g.lineTo(cx, cy + r * 0.52); g.moveTo(cx - r * 0.28, cy + r * 0.52); g.quadraticCurveTo(cx - r * 0.1, cy + r * 0.66, cx, cy + r * 0.52); g.quadraticCurveTo(cx + r * 0.1, cy + r * 0.66, cx + r * 0.28, cy + r * 0.52); g.stroke();
  el(cx, cy + r * 0.72, r * 0.14, r * 0.17, '#ef7d86');
}
export function photoFace(v) { return (g, W, H) => { g.fillStyle = '#fdfaf2'; g.fillRect(0, 0, W, H); g.save(); g.translate(W * 0.07, W * 0.07); g.beginPath(); g.rect(0, 0, W * 0.86, H - W * 0.14); g.clip(); drawDog(g, W * 0.86, H - W * 0.14, v); g.restore(); }; }

// A hand: rounded palm, jointed fingers, thumb and a shirt cuff. Index finger points to -y.
export function makeHand(parent, skin = 0xd79a6e, sleeve = 0x33506e) {
  const g = group(parent), m = phys(skin, { roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xffcdb0) });
  const cap = (r, a, b, p = g) => { const d = b.clone().sub(a); const c = mesh(new THREE.CapsuleGeometry(r, d.length(), 4, 12), m, p); c.position.copy(a).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); return c; };
  const palm = mesh(slabGeo(0.72, 0.68, 0.34, 0.24, 0.1), m, g, 0, 0.3, 0);
  cap(0.105, V(-0.24, 0.05, 0), V(-0.27, -0.42, 0.02)); cap(0.09, V(-0.27, -0.42, 0.02), V(-0.28, -0.78, 0.0));
  for (let i = 0; i < 3; i++) { const x = -0.02 + i * 0.19; cap(0.095, V(x, 0.04, 0.02), V(x, -0.22, 0.12)); cap(0.085, V(x, -0.22, 0.12), V(x, -0.06, 0.26)); }
  cap(0.12, V(-0.3, 0.42, 0.05), V(-0.5, 0.12, 0.2)); cap(0.1, V(-0.5, 0.12, 0.2), V(-0.34, -0.12, 0.3));
  mesh(new THREE.CylinderGeometry(0.34, 0.32, 0.4, 24), m, g, 0, 0.8, 0).scale.z = 0.55;
  mesh(new THREE.CylinderGeometry(0.43, 0.4, 0.26, 24), std(0xf4f1ea), g, 0, 1.02, 0).scale.z = 0.62;
  mesh(new THREE.CylinderGeometry(0.46, 0.43, 1.5, 24), std(sleeve, { roughness: 0.85 }), g, 0, 1.88, 0).scale.z = 0.65;
  return g;
}
