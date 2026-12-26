import { THREE, mesh, group, rng, ctex, clamp } from 'kit';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { stone, brass, noise, canvasTex } from './tex.js';
export const HALF = 10, BACK = -14, FRONT = 38, SPRING = 9;
const std = (o) => new THREE.MeshStandardMaterial(o);
export function makeHall(scene) {
  const LEN = FRONT - BACK, MID = (FRONT + BACK) / 2;
  const floorS = stone([86, 84, 86], [176, 168, 156], 3, 5, 13), wallS = stone([150, 132, 110], [196, 180, 156], 31, 0.16, 0.16, 4), trimS = stone([122, 106, 88], [170, 150, 126], 47, 1, 1, 1);
  const wallM = std({ ...wallS, bumpScale: 3, roughness: 1 }), trim = std({ ...trimS, bumpScale: 2, roughness: 1 }), br = std({ ...brass(8), metalness: 1, roughness: 1, bumpScale: 0.6 });
  const floor = mesh(new THREE.PlaneGeometry(HALF * 2, LEN), std({ ...floorS, bumpScale: 1.5, roughness: 0.9 }), scene, 0, 0, MID); floor.rotation.x = -Math.PI / 2;
  // Wet film: a mirror pass, blurred and masked by puddle noise, added over the stone.
  const pud = noise(512, 5, 5, 5, 77), wet = canvasTex(512, (i) => { const v = 255 * clamp((pud[i] - 0.4) * 4.5); return [v, v, v]; }, false);
  const mir = new Reflector(new THREE.PlaneGeometry(HALF * 2, LEN), { textureWidth: 540, textureHeight: 960, clipBias: 0.002, multisample: 0, shader: { name: 'Wet', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, wet: { value: null } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vP; varying vec3 vW; void main(){ vP=textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse, wet; varying vec4 vP; varying vec3 vW;
      void main(){ vec2 q=vP.xy/vP.w; float w=texture2D(wet,vW.xz*.09).r, d=texture2D(wet,vW.xz*.7).r; vec3 v=normalize(cameraPosition-vW); float f=.05+.95*pow(clamp(1.-v.y,0.,1.),4.); vec3 c=vec3(0.); float s=mix(.012,.003,w); q+=(d-.5)*.006;
      for(int i=-3;i<=3;i++) for(int j=-1;j<=1;j++) c+=min(texture2D(tDiffuse,q+vec2(float(j)*.35,float(i))*s).rgb,vec3(4.)); gl_FragColor=vec4(c/21.*f*mix(.3,1.,w),1.); }` } });
  mir.material.uniforms.wet.value = wet; Object.assign(mir.material, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); mir.rotation.x = -Math.PI / 2; mir.position.set(0, 0.006, MID); scene.add(mir);

  // side walls: one bay is a tall arched window between two piers
  const BAY = 6.5, bays = 8, win = new THREE.Shape(); win.moveTo(-BAY / 2, 0); win.lineTo(BAY / 2, 0); win.lineTo(BAY / 2, SPRING); win.lineTo(-BAY / 2, SPRING); win.closePath();
  const hole = new THREE.Path(); hole.moveTo(-1.5, 2.4); hole.lineTo(-1.5, 6.2); hole.absarc(0, 6.2, 1.5, Math.PI, 0, true); hole.lineTo(1.5, 2.4); hole.closePath(); win.holes.push(hole);
  const wg = new THREE.ExtrudeGeometry(win, { depth: 0.7, bevelEnabled: false, curveSegments: 16 });
  const pierG = new THREE.LatheGeometry([[0.62, 0], [0.62, 0.35], [0.5, 0.5], [0.44, 0.62], [0.41, 7.6], [0.46, 7.7], [0.44, 7.8], [0.6, 8.3], [0.66, 8.4], [0.66, 8.9]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
  const night = ctex(256, 512, (g, _, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1f4a86'); q.addColorStop(0.7, '#3f74ac'); q.addColorStop(1, '#6d94b8'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#10151d'; for (let i = 1; i < 4; i++) g.fillRect((i * w) / 4 - 4, 0, 8, h); for (let i = 1; i < 8; i++) g.fillRect(0, (i * h) / 8 - 4, w, 8); });
  const glass = new THREE.MeshBasicMaterial({ map: night.tx, color: 0x9fb8d8 });
  const shaftT = ctex(128, 256, (g, _, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.sin((x / w) * Math.PI), a = e * e * Math.pow(1 - y / h, 1.3) * 255; im.data.set([150, 190, 255, a], (y * w + x) * 4); } g.putImageData(im, 0, 0); });
  const shaftM = new THREE.MeshBasicMaterial({ map: shaftT.tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.1, side: THREE.DoubleSide });
  const piers = new THREE.InstancedMesh(pierG, trim, (bays + 1) * 2); piers.castShadow = piers.receiveShadow = true; scene.add(piers); let pi = 0; const M = new THREE.Matrix4();
  for (const s of [-1, 1]) for (let i = 0; i <= bays; i++) {
    const z = BACK + i * BAY; piers.setMatrixAt(pi++, M.makeTranslation(s * (HALF - 0.35), 0, z)); if (i === bays) break;
    const o = mesh(wg, wallM, scene, s * HALF, 0, z + BAY / 2); o.rotation.y = (-s * Math.PI) / 2;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3, 5.4), glass); p.position.set(s * (HALF + 0.5), 5.1, z + BAY / 2); p.rotation.y = (-s * Math.PI) / 2; scene.add(p);
    if (s < 0) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 15), shaftM); sh.position.set(-HALF + 5.4, 2.0, z + BAY / 2); sh.rotation.set(0, Math.PI / 2, 0); sh.rotateX(0.95); scene.add(sh); }
  }
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(1.5, 0.5, LEN), trim, scene, s * (HALF - 0.4), SPRING + 0.15, MID);
  // barrel roof with coffers and ribs
  const cof = ctex(256, 256, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); ['#999', '#666', '#333'].forEach((c, i) => { g.fillStyle = c; const a = 34 + i * 20; g.fillRect(a, a, 256 - 2 * a, 256 - 2 * a); }); }); cof.tx.wrapS = cof.tx.wrapT = THREE.RepeatWrapping; cof.tx.repeat.set(12, 30);
  const roofM = std({ color: 0x8a7a68, roughness: 0.95, bumpMap: cof.tx, bumpScale: 14, side: THREE.BackSide }), roof = mesh(new THREE.CylinderGeometry(HALF, HALF, LEN, 40, 1, true, -Math.PI / 2, Math.PI), roofM, scene, 0, SPRING + 0.3, MID); roof.rotation.x = -Math.PI / 2; roof.castShadow = false; roof.scale.z = 0.72;
  const rib = new THREE.TorusGeometry(HALF - 0.1, 0.24, 8, 40, Math.PI); for (let i = 0; i <= bays; i++) mesh(rib, trim, scene, 0, SPRING + 0.3, BACK + i * BAY).scale.y = 0.72;
  // globe lamps on rods: the health lights of the site
  const globes = [], gg = new THREE.SphereGeometry(0.34, 20, 14), rod = new THREE.CylinderGeometry(0.025, 0.025, 5, 6), crown = new THREE.LatheGeometry([[0.03, 0.55], [0.12, 0.42], [0.2, 0.3], [0.3, 0.24], [0.33, 0.12]].map(([a, b]) => new THREE.Vector2(a, b)), 18);
  for (let i = 0; i < bays; i++) for (const s of [-1, 1]) { const z = BACK + (i + 0.5) * BAY, m = new THREE.MeshBasicMaterial({ color: 0xffffff }), g = group(scene, s * 5, 8.2, z); g.add(new THREE.Mesh(gg, m)); mesh(rod, br, g, 0, 3, 0); mesh(crown, br, g); globes.push({ m, z, k: rng(i * 9 + s + 3)() }); }
  const warm = [-9, 4, 17, 30].map((z) => { const l = new THREE.PointLight(0xffb066, 0, 30, 1.6); l.position.set(0, 8.6, z); scene.add(l); return l; });
  const hemi = new THREE.HemisphereLight(0x7f93b4, 0x5a4636, 1.0); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x8fb4ff, 0.9); moon.position.set(-14, 19, 6); scene.add(moon);
  // the far doors, where the traffic comes in
  const fs = new THREE.Shape(); fs.moveTo(-HALF - 1, 0); fs.lineTo(HALF + 1, 0); fs.lineTo(HALF + 1, 17); fs.lineTo(-HALF - 1, 17); fs.closePath();
  for (const x of [-6, 0, 6]) { const p = new THREE.Path(), r = x ? 1.7 : 2.2, y = x ? 4.6 : 5.6; p.moveTo(x - r, 0.01); p.lineTo(x - r, y); p.absarc(x, y, r, Math.PI, 0, true); p.lineTo(x + r, 0.01); p.closePath(); fs.holes.push(p); }
  mesh(new THREE.ExtrudeGeometry(fs, { depth: 0.8, bevelEnabled: false, curveSegments: 24 }), wallM, scene, 0, 0, FRONT);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), glass); sky.position.set(0, 4.5, FRONT + 0.9); sky.rotation.y = Math.PI; scene.add(sky);
  // dust in the air
  const N = 1400, dr = rng(5), dp = new Float32Array(N * 3), base = Float32Array.from({ length: N * 3 }, (_, i) => [(dr() - 0.5) * 17, dr() * 8, BACK + 1 + dr() * 34][i % 3]);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const soft = ctex(32, 32, (g) => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); });
  const dustM = new THREE.PointsMaterial({ map: soft.tx, size: 0.035, color: 0xffe2b8, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), dust = new THREE.Points(dg, dustM); dust.frustumCulled = false; scene.add(dust);
  const c = new THREE.Color();
  // sick: 0..1 flicker under load. on(z): 0..1 power of the row at z.
  return { br, trim, mir, update({ w, hit, sick, on }) {
    globes.forEach((g) => { const flick = 1 - sick * 0.55 * (0.5 + 0.5 * Math.sin(w * (11 + g.k * 9) + g.k * 40) > 0.62 ? 1 : 0.35); g.m.color.copy(c.set(0xffb463)).multiplyScalar(2.3 * (1 - 0.35 * hit) * flick * on(g.z) + 0.02); });
    warm.forEach((l, i) => { l.intensity = 62 * on(l.position.z) * (1 - 0.4 * hit) * (1 - 0.35 * sick * (0.5 + 0.5 * Math.sin(w * 13 + i * 2))); });
    const amb = on(8); hemi.intensity = 0.12 + 0.88 * amb; scene.environmentIntensity = 0.06 + 0.69 * amb;
    for (let i = 0; i < N; i++) { dp[i * 3] = base[i * 3] + 0.4 * Math.sin(w * 0.5 + i); dp[i * 3 + 1] = (base[i * 3 + 1] + w * 0.12 + 0.2 * Math.sin(w * 0.8 + i * 1.7)) % 8; dp[i * 3 + 2] = base[i * 3 + 2] + 0.3 * Math.cos(w * 0.4 + i * 2.1); }
    dg.attributes.position.needsUpdate = true; dustM.opacity = 0.3 + 0.3 * hit;
  } };
}
