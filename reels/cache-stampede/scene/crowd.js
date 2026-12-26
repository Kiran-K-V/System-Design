import { THREE, rng, clamp, ctex, V } from 'kit';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wool } from './tex.js';
const HIP = 0.9, KNEE = 0.48, SHO = 1.42, ELB = 1.13;
// limb: 0 body, 1 leg, 2 arm. side: -1 or 1. low: 1 below the knee or elbow.
function part(geo, color, coat, limb = 0, side = 0, low = 0) {
  const n = geo.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3), l = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a.set([c.r, c.g, c.b], i * 3); l.set([limb, side, low, coat], i * 4); }
  geo.setAttribute('aCol', new THREE.BufferAttribute(a, 3)); geo.setAttribute('aLimb', new THREE.BufferAttribute(l, 4)); return geo.index ? geo.toNonIndexed() : geo;
}
const lathe = (pts, sx = 1, sz = 1, seg = 14) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(sx, 1, sz); return g; };
const at = (g, x, y, z) => g.translate(x, y, z);
function person(kind) {
  const P = [], skin = [0xc98f6b, 0x8a5a3c, 0xe0b08d][kind], dark = 0x23252b;
  P.push(part(lathe([[0.3, 0.62], [0.285, 0.64], [0.25, 0.86], [0.205, 1.06], [0.225, 1.26], [0.235, 1.38], [0.17, 1.47], [0.075, 1.5], [0.07, 1.53]], 1, 0.66, 18), 0xffffff, 1));
  P.push(part(lathe([[0.135, 1.44], [0.14, 1.47], [0.12, 1.54], [0.105, 1.545]], 1, 0.82), 0xffffff, 0.75));
  P.push(part(lathe([[0, 1.5], [0.055, 1.5], [0.055, 1.57], [0.075, 1.6], [0.098, 1.66], [0.103, 1.73], [0.085, 1.8], [0.04, 1.84], [0, 1.845]], 0.86, 1, 14), skin, 0));
  for (const s of [-1, 1]) { P.push(part(at(new THREE.SphereGeometry(0.0125, 7, 6), s * 0.034, 1.715, 0.087), 0x120c0a, 0)); P.push(part(at(new THREE.BoxGeometry(0.034, 0.007, 0.012), s * 0.034, 1.742, 0.094), 0x2a1a12, 0)); }
  P.push(part(at(new THREE.ConeGeometry(0.018, 0.05, 5), 0, 1.69, 0.105), skin, 0));
  if (kind !== 1) P.push(part(at(lathe([[0.1, 1.6], [0.109, 1.66], [0.11, 1.75], [0.08, 1.8]], 0.9, 1, 14), 0, 0, -0.02), [0x1d1410, 0, 0x4a3420][kind], 0));
  if (kind === 0) P.push(part(lathe([[0.17, 1.755], [0.175, 1.765], [0.115, 1.775], [0.112, 1.86], [0.09, 1.885], [0, 1.87]], 0.92, 1.05, 18), dark, 0.15));
  if (kind === 1) { P.push(part(at(lathe([[0.113, 1.63], [0.116, 1.72], [0.1, 1.81], [0.05, 1.865], [0, 1.87]], 0.9, 1, 14), 0, 0, -0.018), 0x2a1a12, 0)); P.push(part(at(new THREE.TorusGeometry(0.095, 0.042, 7, 14).rotateX(Math.PI / 2), 0, 1.535, 0.01), 0x9c3b2e, 0)); }
  if (kind === 2) { P.push(part(lathe([[0.112, 1.73], [0.118, 1.76], [0.108, 1.82], [0.06, 1.89], [0, 1.9]], 0.9, 1, 14), 0x4a5560, 0)); P.push(part(at(lathe([[0, 1.0], [0.15, 1.0], [0.165, 1.05], [0.16, 1.3], [0.11, 1.4], [0, 1.41]], 1, 0.62, 12), 0, 0, -0.2), 0x5b4a2f, 0)); }
  if (kind !== 2) P.push(part(at(new THREE.BoxGeometry(0.09, 0.24, 0.32), -0.36, 0.72, 0.02), 0x5a3520, 0, 2, -1, 1));
  for (const s of [-1, 1]) {
    P.push(part(at(lathe([[0.066, KNEE], [0.075, 0.6], [0.095, HIP]], 1, 1, 9), s * 0.105, 0, 0), dark, 0, 1, s, 0));
    P.push(part(at(lathe([[0.055, 0.08], [0.058, 0.2], [0.068, KNEE + 0.02]], 1, 1, 9), s * 0.105, 0, 0), dark, 0, 1, s, 1));
    P.push(part(at(lathe([[0, 0], [0.056, 0], [0.058, 0.05], [0.045, 0.09], [0, 0.1]], 0.9, 2.1, 10), s * 0.105, 0, 0.05), 0x17120f, 0, 1, s, 1));
    P.push(part(at(lathe([[0.058, ELB], [0.066, 1.3], [0.07, SHO], [0.03, 1.47]], 1, 1, 9), s * 0.248, 0, 0), 0xffffff, 1, 2, s, 0));
    P.push(part(at(lathe([[0.05, 0.9], [0.055, 1.0], [0.06, ELB + 0.02]], 1, 1, 9), s * 0.27, 0, 0), 0xffffff, 0.92, 2, s, 1));
    P.push(part(at(lathe([[0, 0.8], [0.03, 0.81], [0.036, 0.86], [0.03, 0.91]], 0.7, 1.1, 8), s * 0.27, 0, 0), skin, 0, 2, s, 1));
  }
  return mergeGeometries(P);
}
const HEAD = `attribute vec3 aCol; attribute vec4 aLimb; attribute vec3 iCoat; attribute vec3 iGait; varying vec3 vC;
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
void gait(inout vec3 p, inout vec3 n){ if(aLimb.x<0.5) return; float ph=iGait.x, r=iGait.y, leg=step(aLimb.x,1.5), sw=sin(ph)*aLimb.y;
 float hip=mix(${SHO},${HIP},leg), knee=mix(${ELB},${KNEE},leg);
 float a=mix(sw*mix(.06,.95,r), -sw*mix(.03,.85,r)-.12*r, leg);
 float b=mix(-mix(.18,1.45,r), r*(.35+.95*max(0.,cos(ph)*aLimb.y)), leg);
 float up=iGait.z*(1.-leg)*step(0.,aLimb.y); a=mix(a,-2.85,up); b=mix(b,-.12-1.2*up*(1.-up),up);
 if(aLimb.z>.5){ p.y-=knee; p=rx(p,b); p.y+=knee; n=rx(n,b);} p.y-=hip; p=rx(p,a); p.y+=hip; n=rx(n,a);}
`;
const patch = (m) => { m.onBeforeCompile = (s) => {
  s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=vec3(position); vec3 dn=vec3(0.,1.,0.); gait(transformed,dn); vC=mix(aCol,iCoat,aLimb.w);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(normal); vec3 dp=position; gait(dp,objectNormal);');
  s.fragmentShader = 'varying vec3 vC;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vC;'); }; return m; };
const mk = (scene, kd, coats, tex) => {
  const g = person(kd), n = coats.length; g.setAttribute('iCoat', new THREE.InstancedBufferAttribute(new Float32Array(coats.flatMap((c) => [c.r, c.g, c.b])), 3));
  const gait = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('iGait', gait);
  const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 0.88, map: tex.map, bumpMap: tex.bumpMap, bumpScale: 1.2 })), n);
  m.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); m.customDistanceMaterial = patch(new THREE.MeshDistanceMaterial());
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return { gait, m };
};
// Right hand in the person's own space. The same angles as gait() in the shader.
export function hand(up, run = 0) { const a = -0.12 * run * (1 - up) - 2.85 * up, b = -0.18 * (1 - up) - (0.12 + 1.2 * up * (1 - up)) * up, y1 = -0.28 * Math.cos(b), z1 = -0.28 * Math.sin(b), y = y1 - 0.29; return V(0.248, 1.42 + y * Math.cos(a) - z1 * Math.sin(a), y * Math.sin(a) + z1 * Math.cos(a)); }
export function makeCrowd(scene, K) {
  const r = rng(11), P = [], coats = [0x3a3f4a, 0x59483a, 0x6b2f2a, 0x2f4a4c, 0x7a6a50, 0x3c3350, 0x44513a, 0x8a5a34, 0x2b3142];
  for (let row = 0; row < 23; row++) for (let c = 0; c < 18; c++) {
    const x = (c - 8.5) * 0.98 + (row % 2) * 0.45 + (r() - 0.5) * 0.45, z = 4.7 + row * 0.95 + (r() - 0.5) * 0.45 - Math.min(2.2, x * x * 0.045);
    P.push({ hx: x, hz: z, r1: r(), r2: r(), r3: r(), s: 0.93 + r() * 0.14, coat: new THREE.Color(coats[(r() * coats.length) | 0]).offsetHSL(0, 0, (r() - 0.5) * 0.07) });
  }
  P.sort((a, b) => Math.hypot(a.hx, a.hz) - Math.hypot(b.hx, b.hz));
  let k = 0; for (let rad = 1.5; k < P.length; rad += 0.62) { const n = Math.floor((Math.PI * 0.94 * rad) / 0.6); for (let i = 0; i < n && k < P.length; i++, k++) { const an = ((i + 0.5) / n - 0.5) * Math.PI * 0.94, p = P[k]; p.tx = clamp(Math.sin(an) * rad + (p.r1 - 0.5) * 0.2, -8.8, 8.8); p.tz = -13.2 + Math.cos(an) * rad + (p.r2 - 0.5) * 0.2; } }
  for (const p of P) { const side = Math.sign(p.hx || 1), mx = side * (2.3 + Math.abs(p.hx) * 0.3 + p.r3 * 0.8); p.cx = 2 * mx - (p.hx + p.tx) / 2; p.cz = 2 * -0.6 - (p.hz + p.tz) / 2 + (p.hz - 3) * 0.25; p.len = Math.hypot(mx - p.hx, p.hz) + Math.hypot(mx - p.tx, p.tz); p.t0 = K.down - 0.05 + p.hz * 0.06 + p.r1 * 0.5; p.v = 5.2 + p.r2 * 1.8; }
  // the second wave comes in from the far doors
  const X = []; for (let row = 0; row < 14; row++) for (let c = 0; c < 17; c++) { const hx = (c - 8) * 1.0 + (r() - 0.5) * 0.5, hz = 26.8 + row * 0.85 + (r() - 0.5) * 0.4, tx = hx * 0.95, tz = -1.5 + row * 0.8 + r() * 0.5; const side = Math.sign(hx || 1); X.push({ hx, hz, tx, tz: Math.abs(tx) < 2.2 && tz < 1.8 ? 2 + r() : tz, cx: hx + side * 0.6, cz: 15, r1: r(), r2: r(), r3: r(), s: 0.93 + r() * 0.14, coat: new THREE.Color(coats[(r() * coats.length) | 0]).offsetHSL(0, 0, (r() - 0.5) * 0.07), t0: row * 0.07 + r() * 0.5, v: 6.2 + r() * 1.6, extra: 1 }); }
  X.forEach((p) => { p.len = Math.hypot(p.tx - p.hx, p.tz - p.hz); });
  const tex = wool(5), sets = [P, X].flatMap((G) => [0, 1, 2].map((kd) => { const L = G.filter((_, i) => (i * 7 + ((i / 5) | 0)) % 3 === kd); return { L, ...mk(scene, kd, L.map((p) => p.coat), tex) }; }));
  // request cards: everyone asks for the same key
  const cf = ctex(256, 340, (g, _, w, h) => { g.fillStyle = '#f1e6cc'; g.fillRect(0, 0, w, h); const q = rng(3); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(110,80,40,${q() * 0.1})`; g.fillRect(q() * w, q() * h, 1 + q() * 7, 1); } g.fillStyle = '#23303a'; g.textAlign = 'center'; g.font = "700 54px 'LAT'"; g.fillText('GET', w / 2, 90); g.fillRect(28, 116, w - 56, 5); g.font = "700 62px 'LAT'"; g.fillText('home', w / 2, 200); g.fillText('feed', w / 2, 264); });
  const cards = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.48, 0.008), new THREE.MeshStandardMaterial({ map: cf.tx, roughness: 0.8, emissive: 0xffffff, emissiveMap: cf.tx, emissiveIntensity: 0.16 }), P.length); cards.frustumCulled = false; cards.castShadow = true; scene.add(cards); P.forEach((p, i) => { p.i = i; });
  const act = mk(scene, 1, [new THREE.Color(0x1f7a5c)], tex);
  const M4 = new THREE.Matrix4(), MC = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), S = V(), O = V();
  return { P,
  // rc: run clock of the main crowd. ec: run clock of the second wave, or null when it is hidden. up: arm height. toss: seconds since the cards were thrown.
  update({ w, rc, ec, up, toss, cam, clear = 1.45 }) {
    cards.visible = up > 0.02 || (toss > 0 && toss < 2);
    for (const { L, gait, m } of sets) { const X = L[0].extra; m.visible = !X || ec !== null; if (!m.visible) continue; const clk = X ? ec : rc;
    L.forEach((p, i) => {
      const T = p.len / p.v, q = clamp((clk - p.t0) / T), u = q < 0.12 ? (q * q) / 0.24 / 0.94 : (q - 0.06) / 0.94, run = clamp((clk - p.t0) / 0.3) * clamp((1 - q) * T / 0.25);
      const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; let x = a * p.hx + b * p.cx + c * p.tx, z = a * p.hz + b * p.cz + c * p.tz;
      const dx = 2 * (1 - u) * (p.cx - p.hx) + 2 * u * (p.tx - p.cx), dz = 2 * (1 - u) * (p.cz - p.hz) + 2 * u * (p.tz - p.cz);
      const face0 = Math.atan2(-x, -z) + (p.r3 - 0.5) * 0.5, face1 = Math.atan2(-x, -13.4 - z); let h = run > 0 ? Math.atan2(dx, dz) : q >= 1 ? face1 : face0;
      const rest = q >= 1 || u > 0.5 ? face1 : face0, d = Math.atan2(Math.sin(h - rest), Math.cos(h - rest)); h = rest + d * run;
      const ex = x - cam.x, ez = z - cam.z, e = Math.hypot(ex, ez) || 1, keep = clear * clamp((2.6 - cam.y) / 0.5); if (e < keep) { x = cam.x + (ex / e) * keep; z = cam.z + (ez / e) * keep; }
      const ph = p.r1 * 6.28 + w * (2.2 + run * (9 + p.r2 * 2)), press = clamp((clk - p.t0 - T) / 0.3) * Math.sin(w * 7 + p.r3 * 6.28), lift = X ? 0 : clamp(up * 1.6 - p.r2 * 0.6);
      gait.setXYZ(i, ph, run, lift); E.set(0.03 + 0.2 * run + 0.06 * press, h, 0.02 * Math.sin(w * 1.3 + p.r2 * 6.28)); Q.setFromEuler(E);
      M4.compose(O.set(x, 0.05 * run * Math.abs(Math.cos(ph)), z), Q, S.setScalar(p.s)); m.setMatrixAt(i, M4);
      if (!X && cards.visible) { const f = toss - p.r3 * 0.35, hv = hand(lift); hv.y += 0.2 * lift; MC.makeRotationX(-0.12); MC.setPosition(hv);
        if (f > 0) { const g = O.copy(hv).applyMatrix4(M4); g.y += 3.6 * f - 4.9 * f * f; g.x += (p.r1 - 0.5) * 2.4 * f; g.z += (p.r2 - 0.2) * 1.6 * f; MC.makeRotationFromEuler(new THREE.Euler(f * (4 + p.r1 * 7), f * (3 + p.r2 * 6), f * 3)).setPosition(g); if (g.y < 0) MC.makeScale(0, 0, 0); cards.setMatrixAt(p.i, MC); }
        else { if (lift < 0.05) MC.makeScale(0, 0, 0); cards.setMatrixAt(p.i, M4.multiply(MC)); } }
    }); gait.needsUpdate = true; m.instanceMatrix.needsUpdate = true; } cards.instanceMatrix.needsUpdate = true; },
  // the one person who matters. Returns the hand position in the world.
  actor(a, w) { act.m.visible = !!a; if (!a) return V(0, -9, 0); act.gait.setXYZ(0, w * 11, a.run, a.up); act.gait.needsUpdate = true; Q.setFromEuler(E.set(0.03 + 0.2 * a.run + (a.lean || 0), a.h, 0)); M4.compose(O.set(a.x, 0.05 * a.run * Math.abs(Math.cos(w * 11)), a.z), Q, S.setScalar(1.03)); act.m.setMatrixAt(0, M4); act.m.instanceMatrix.needsUpdate = true; return hand(a.up, a.run).applyMatrix4(M4); } };
}
