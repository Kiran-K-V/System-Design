import { THREE, mesh, group, rng, ctex, clamp, lerp, V, bigText } from 'kit';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { steel, stone } from './tex.js';
const std = (o) => new THREE.MeshStandardMaterial(o), add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
export const SLOT = V(0, 4.36, -13.68);
// Threads of light from the lamp to each person. side: -1, 0 (all) or 1.
export function makeThreads(scene, P) {
  const from = V(0, 2.05, 0), G = P.map((p, i) => { const to = V(p.hx, 1.72 * p.s, p.hz), mid = from.clone().lerp(to, 0.5); mid.y += 0.7 + 0.12 * from.distanceTo(to); const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 14, 0.011, 4), n = g.attributes.position.count, a = new Float32Array(n * 2); for (let k = 0; k < n; k++) a.set([from.distanceTo(to), p.hx], k * 2); g.setAttribute('aD', new THREE.BufferAttribute(a, 2)); return g; });
  const m = new THREE.ShaderMaterial({ ...add, uniforms: { r: { value: 0 }, a: { value: 0 }, w: { value: 0 }, side: { value: 0 }, c: { value: new THREE.Color() } }, vertexShader: 'attribute vec2 aD; varying vec3 q; void main(){ q=vec3(uv.x*aD.x,aD); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float r,a,w,side; uniform vec3 c; varying vec3 q; void main(){ if(q.x>r||side*q.z<-.01) discard; float tip=exp(-(r-q.x)*1.6), pulse=pow(.5+.5*sin(q.x*1.6-w*7.+q.z),8.); gl_FragColor=vec4(c*a*smoothstep(.9,3.,q.x)*(.14+.75*pulse+1.6*tip),1.); }' });
  const o = new THREE.Mesh(mergeGeometries(G), m); o.frustumCulled = false; scene.add(o);
  return ({ r, a, w, side, amber }) => { o.visible = a > 0; Object.entries({ r, a, w, side }).forEach(([k, v]) => { m.uniforms[k].value = v; }); m.uniforms.c.value.setRGB(...(amber ? [1, 0.5, 0.14] : [0.35, 0.72, 1])); };
}
const paper = (bad) => ctex(512, 700, (g, _, w, h) => { g.fillStyle = bad ? '#ff9a86' : '#eef8ff'; g.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 5000; i++) { g.fillStyle = bad ? `rgba(90,10,0,${r() * 0.14})` : `rgba(60,90,120,${r() * 0.09})`; g.fillRect(r() * w, r() * h, 1 + r() * 9, 1); }
  if (bad) for (let i = 0; i < 320; i++) { const s = (r() * 4) | 0, u = r(), x = s < 2 ? u * w : s === 2 ? 0 : w, y = s === 0 ? 0 : s === 1 ? h : u * h, q = 14 + r() * 34; g.fillStyle = `rgba(24,6,2,${0.25 + r() * 0.5})`; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
  g.fillStyle = bad ? '#5a0a02' : '#17415f'; g.textAlign = 'center'; g.font = "700 104px 'LAT'"; g.fillText(bad ? 'ERROR' : 'ANSWER', w / 2, bad ? 390 : 150, 440); if (!bad) [0.9, 0.7, 0.82, 0.55, 0.88].forEach((k, i) => g.fillRect(60, 240 + i * 74, (w - 120) * k, 24)); });
export function makeCards(scene) {
  const g = new THREE.BoxGeometry(0.42, 0.575, 0.01), T = [paper(false), paper(true)], M = T.map((t) => new THREE.MeshStandardMaterial({ map: t.tx, roughness: 0.7, emissive: 0xffffff, emissiveMap: t.tx, emissiveIntensity: 0.45 }));
  const hero = mesh(g, M[0], scene), N = 46, err = new THREE.InstancedMesh(g, M[1], N), r = rng(41), Q = Array.from({ length: N }, () => [r(), r(), r(), r(), r()]), X = new THREE.Matrix4(), E = new THREE.Euler(); err.frustumCulled = false; err.castShadow = true; scene.add(err);
  // hero: { p, rot, bad, s }. burst: seconds since the vault began to throw errors, or below 0.
  return (h, burst) => { hero.visible = !!h; if (h) { hero.material = M[h.bad ? 1 : 0]; hero.position.copy(h.p); hero.rotation.set(...h.rot); hero.scale.setScalar(h.s ?? 1); }
    err.visible = burst > 0; if (err.visible) Q.forEach((q, i) => { const f = burst - i * 0.1; if (f <= 0) { err.setMatrixAt(i, X.makeScale(0, 0, 0)); return; } const vx = (q[0] - 0.5) * 6, vy = 2.2 + q[1] * 4, vz = 5 + q[2] * 7; let y = SLOT.y + vy * f - 4.9 * f * f, ff = f; const fl = 0.02 + q[3] * 0.03, tl = (vy + Math.sqrt(vy * vy + 19.6 * SLOT.y)) / 9.8; if (f > tl) { ff = tl; y = fl; } X.makeRotationFromEuler(f > tl ? E.set(-Math.PI / 2, 0, q[4] * 6) : E.set(ff * (3 + q[3] * 8), ff * (2 + q[4] * 7), ff * 4)).setPosition(vx * ff, y, SLOT.z + vz * ff); err.setMatrixAt(i, X); }); err.instanceMatrix.needsUpdate = true; };
}
// A fence of brass bars between crowd and vault, with two leaves in the middle.
export function makeGate(scene, br) {
  const G = group(scene, 0, -3.2, -5), bar = new THREE.CylinderGeometry(0.035, 0.035, 2.7, 8).translate(0, 1.35, 0), tip = new THREE.ConeGeometry(0.07, 0.24, 8).translate(0, 2.8, 0), M = new THREE.Matrix4(), xs = []; for (let x = 1.35; x < 9.4; x += 0.3) xs.push(x, -x);
  for (const g of [bar, tip]) { const m = new THREE.InstancedMesh(g, br, xs.length); xs.forEach((x, i) => m.setMatrixAt(i, M.makeTranslation(x, 0, 0))); m.castShadow = true; m.frustumCulled = false; G.add(m); }
  for (const s of [-1, 1]) { for (const y of [0.35, 1.5, 2.45]) mesh(new THREE.BoxGeometry(8.1, 0.07, 0.07), br, G, s * 5.35, y, 0); mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.0, 16).translate(0, 1.5, 0), br, G, s * 1.28, 0, 0); mesh(new THREE.SphereGeometry(0.17, 18, 12), br, G, s * 1.28, 3.1, 0); }
  const leaves = [-1, 1].map((s) => { const l = group(G, s * 1.18, 0, 0); for (let i = 0; i < 5; i++) { mesh(bar, br, l, -s * (0.1 + i * 0.24), 0, 0); mesh(tip, br, l, -s * (0.1 + i * 0.24), 0, 0); } for (const y of [0.35, 1.5, 2.45]) mesh(new THREE.BoxGeometry(1.12, 0.06, 0.06), br, l, -s * 0.57, y, 0); return [l, s]; });
  return (up, open) => { G.visible = up > 0; G.position.y = -3.3 * (1 - up); leaves.forEach(([l, s]) => { l.rotation.y = -s * open * 1.45; }); };
}
export function makeToken(scene) {
  const f = ctex(256, 256, (g) => { g.fillStyle = '#ffce5a'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#8a5a10'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 100, 0, 7); g.stroke(); g.fillStyle = '#7a4c08'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "700 52px 'LAT'"; g.fillText('TOKEN', 128, 134, 170); });
  const side = std({ color: 0xffc23d, metalness: 1, roughness: 0.25 }), face = std({ map: f.tx, metalness: 0.75, roughness: 0.32, emissive: 0xffb52e, emissiveMap: f.tx, emissiveIntensity: 0.45 }), c = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 48), [side, face, face], scene), l = new THREE.PointLight(0xffc860, 0, 4, 1.6); scene.add(l);
  return (p, rot = [0, 0, 0]) => { c.visible = !!p; l.intensity = p ? 3 : 0; if (p) { c.position.copy(p); c.rotation.set(...rot); l.position.copy(p).y += 0.25; } };
}
// The feedback loop: chevrons run round a ring that joins lamp and vault.
export function makeLoop(scene) {
  const m = new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { a: { value: 0 }, w: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float a,w; varying vec2 q; void main(){ float r=length(q), an=atan(q.y,q.x)/6.28318, e=(r-.9)/.1; float v=fract(an*14.+w-abs(e)*.42); float on=smoothstep(.0,.06,v)*(1.-smoothstep(.5,.56,v)); float ed=smoothstep(1.,.85,abs(e)); gl_FragColor=vec4(vec3(1.,.13,.05)*a*ed*(.08+.62*on),1.); }' });
  const o = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 128), m); o.rotation.x = -Math.PI / 2; o.position.set(0, 2.9, -6.6); scene.add(o);
  return (a, w, s) => { o.visible = a > 0; m.uniforms.a.value = a; m.uniforms.w.value = w; o.scale.set(4.2 * s, 7.4 * s, 1); };
}
export function makeTitle(scene) {
  const G = group(scene, 0, 5.2, -3.6), L = ['CACHE', 'STAMPEDE'].map((s, i) => { const g = bigText(G, s, '#ffe3a8', '#8a3a10'); return g; }); G.rotation.x = -Math.PI / 2;
  return (k, a) => { G.visible = a > 0; L.forEach((g, i) => { const s = (i ? 0.74 : 0.98) * lerp(2.4, 1, clamp(k * 1.25 - i * 0.25)); g.scale.setScalar(s); g.position.set(0, i ? -0.52 : 0.52, 0); g.traverse((o) => { if (o.material) { o.material.opacity = a * clamp(k * 3 - i * 0.7); o.material.depthTest = false; o.renderOrder = 20; } }); }); };
}
export function makeSwitch(scene, br) {
  const S = steel(52), G = group(scene, 0.62, 0, 28.7), st = std({ ...S, metalness: 1, roughness: 1, bumpScale: 1 }), slate = std({ ...stone([44, 46, 52], [90, 92, 98], 71, 1, 1, 1), roughness: 0.8 }); mesh(new RoundedBoxGeometry(0.34, 1.2, 0.24, 2, 0.02), st, G, 0, 0.6, 0); mesh(new RoundedBoxGeometry(0.78, 1.2, 0.1, 2, 0.02), slate, G, 0, 1.75, 0.05);
  const lab = ctex(512, 110, (g, _, w, h) => { g.fillStyle = '#b98a45'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1b0a'; g.font = "700 74px 'LAT'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SITE POWER', w / 2, h / 2 + 4, 460); }), lp = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.135), std({ map: lab.tx, metalness: 0.4, roughness: 0.45 })); lp.position.set(0, 1.26, 0.105); G.add(lp);
  for (const x of [-0.17, 0.17]) { for (const y of [1.55, 2.12]) mesh(new RoundedBoxGeometry(0.09, 0.13, 0.12, 2, 0.012), br, G, x, y, 0.13); }
  const lev = group(G, 0, 1.55, 0.17); for (const x of [-0.17, 0.17]) mesh(new THREE.BoxGeometry(0.035, 0.62, 0.05).translate(0, 0.31, 0), br, lev, x, 0, 0); mesh(new THREE.BoxGeometry(0.4, 0.06, 0.06), br, lev, 0, 0.62, 0); mesh(new THREE.LatheGeometry([[0, 0], [0.028, 0], [0.034, 0.08], [0.048, 0.2], [0.035, 0.27], [0, 0.28]].map(([a, b]) => new THREE.Vector2(a, b)), 18), std({ color: 0xb3221a, roughness: 0.3 }), lev, 0, 0.64, 0); 
  const l = new THREE.PointLight(0xffd0a0, 0, 5, 1.5); l.position.set(-0.4, 2.6, 30.2); scene.add(l);
  return (on, off) => { G.visible = on; l.intensity = on ? 5 * (1 - off * 0.9) : 0; lev.rotation.x = off * 2.35; };
}
