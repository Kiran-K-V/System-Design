// The one bottle. Same shape, size and material for the whole film; only the contents change.
import { THREE, phys, std, metal, mesh, group, ctex, V, clamp, lerp, rng, pr, ease, textLine, EASE } from './kit.js';
import { FLOOR } from './set.js';

const RAW = [[0.001, 0.05], [1.45, 0.05], [1.75, 0.12], [1.85, 0.36], [1.85, 1.4], [1.85, 2.4], [1.76, 2.82], [1.4, 3.18], [0.96, 3.44], [0.76, 3.7], [0.72, 4.2], [0.72, 4.92], [0.82, 4.98], [0.85, 5.08], [0.79, 5.17]];
// round the shoulder: a centripetal curve through the body and neck points, the base and lip stay as drawn
const PROFILE = [...RAW.slice(0, 4), ...new THREE.CatmullRomCurve3(RAW.slice(4, 12).map(([r, y]) => V(r, y)), false, 'centripetal').getPoints(48).map((v) => [v.x, v.y]), ...RAW.slice(12)];
export const MOUTH = 5.17;
export const radiusAt = (y) => { for (let i = 1; i < PROFILE.length; i++) { const [r0, y0] = PROFILE[i - 1], [r1, y1] = PROFILE[i]; if (y <= y1 && y1 > y0) return y <= y0 ? r1 : lerp(r0, r1, (y - y0) / (y1 - y0)); } return 0.75; };

export function makeBottle(scene, K, sparkle) {
  const g = group(scene);
  const pts = PROFILE.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 72); geo.computeVertexNormals();
  const rimMat = (side, strength) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side,
    uniforms: { uS: { value: strength }, uTint: { value: new THREE.Color(0xdff2ff) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=-mv.xyz; vY=position.y; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float uS; uniform vec3 uTint; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec3 n=normalize(vN); float f=1.0-abs(dot(n,normalize(vV))); float rim=pow(f,2.6);
        float band=smoothstep(0.035,0.0,abs(n.x+0.68))*0.55+smoothstep(0.09,0.02,abs(n.x+0.52))*0.14+smoothstep(0.02,0.0,abs(n.x-0.76))*0.3;
        band*=smoothstep(0.3,0.9,vY)*(1.0-smoothstep(4.6,5.1,vY));
        float a=clamp(rim*0.85+band+0.035,0.0,0.9)*uS; gl_FragColor=vec4(mix(uTint,vec3(1.0),band+rim*0.5),a); }` });
  const back = new THREE.Mesh(geo, rimMat(THREE.BackSide, 0.55)); back.renderOrder = 1; g.add(back);
  const refl = new THREE.Mesh(geo, phys(0x000000, { roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, envMapIntensity: 0.9 })); refl.renderOrder = 20; g.add(refl);
  const front = new THREE.Mesh(geo, rimMat(THREE.FrontSide, 1)); front.renderOrder = 21; g.add(front);
  const lipMat = phys(0xcfe9f5, { roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.55, envMapIntensity: 2 });
  const lip = mesh(new THREE.TorusGeometry(0.81, 0.07, 16, 72), lipMat, g, 0, 5.1, 0); lip.rotation.x = Math.PI / 2; lip.renderOrder = 22; lip.castShadow = false;
  const foot = mesh(new THREE.TorusGeometry(1.7, 0.1, 16, 72), lipMat, g, 0, 0.13, 0); foot.rotation.x = Math.PI / 2; foot.renderOrder = 22;

  // plinth with the year dial printed round its side
  const years = ['2023', '1956-80s', '1990s', '2012', '2017', '2022'];
  const dialTex = ctex(2048, 96, (q) => { q.fillStyle = '#e9e1d0'; q.fillRect(0, 0, 2048, 96); q.fillStyle = '#8a8172'; for (let i = 0; i < 120; i++) q.fillRect((i * 2048) / 120, 0, 3, i % 5 ? 10 : 18); years.forEach((y, i) => textLine(q, y, (((i + 0.5) / 6) * 2048), 56, 58, '#1b1714')); });
  const dial = group(g, 0, FLOOR, 0);
  const side = mesh(new THREE.CylinderGeometry(2.12, 2.12, 0.34, 96, 1, true), std(0xffffff, { map: dialTex.tx, roughness: 0.45, metalness: 0.1 }), dial, 0, 0.19, 0);
  mesh(new THREE.CylinderGeometry(2.04, 2.12, 0.06, 96), metal(0xbfb6a6, 0.35), dial, 0, 0.39, 0);
  mesh(new THREE.CylinderGeometry(2.17, 2.19, 0.07, 96), metal(0x6d665c, 0.4), dial, 0, 0.03, 0);
  const pointer = mesh(new THREE.ConeGeometry(0.13, 0.28, 3), std(0xff4d4f, { roughness: 0.3 }), g, 0, FLOOR + 0.56, 2.36); pointer.rotation.x = Math.PI;
  // dial stops: 2023 (now) -> 1956 -> 1990s -> 2012 -> 2017 -> 2022 -> 2023
  const stops = [[K.b2, 1], [K.b3, 2], [K.b4, 3], [K.y2017, 4], [K.b5, 5], [K.b6, 6], [K.end - 1.4, 6]];
  const dialAngle = (t) => { let v = 0; for (const [at, to] of stops) v = lerp(v, to, t >= at ? M_spring(t - at) : 0); return -(v + 0.5) * (Math.PI / 3); };
  const M_spring = (u) => window.Motion.spring(u, { zeta: 0.75, omega: 9 });

  // light beads: what the model could do if nothing blocked it
  const N = 230, R = rng(7);
  const beads = Array.from({ length: N }, (_, i) => {
    const d = { ph: R(), r: Math.sqrt(R()), a: R() * Math.PI * 2, s: 0.055 + R() * 0.055, w: R(), j: R() * 6 };
    const y = 0.2 + Math.pow(R(), 0.85) * (i % 5 === 0 ? 3.35 : 2.5); d.py = y; d.px = Math.cos(d.a) * d.r * (radiusAt(y) - 0.14); d.pz = Math.sin(d.a) * d.r * (radiusAt(y) - 0.14); return d;
  });
  const beadMat = std(0xffd59a, { emissive: 0xffa53d, emissiveIntensity: 1.15, roughness: 0.35 });
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), beadMat, N); inst.frustumCulled = false; g.add(inst);
  const glow = new THREE.PointLight(0xffb259, 8, 7, 1.6); glow.position.set(0, 1.4, 0); g.add(glow);

  // block amount over time (1 = neck jammed); flow is its integral, so it stays a pure function of t
  const blockKeys = [[K.collide, 1, 0.6], [K.b3 + 0.3, 0, 0.8], [K.label, 1, 0.8], [K.lanes, 0, 0.7], [K.y2017, 0.55, 0.7], [K.shoot, 0, 0.6], [K.knock, 0.8, 0.6], [K.lit, 0, 0.6], [K.red, 0.6, 0.6], [K.pass, 0, 0.7], [K.collapse, 0.25, 1.0]];
  const block = (t) => { let v = 0; for (const [at, to, d] of blockKeys) v = lerp(v, to, clamp((t - at) / d)); return v; };
  const flowT = new Float32Array(Math.ceil(K.end * 60) + 2); for (let i = 1; i < flowT.length; i++) flowT[i] = flowT[i - 1] + (1 - block(i / 60)) * (0.13 / 60);
  const flow = (t) => { const x = clamp(t, 0, K.end) * 60, i = Math.floor(x); return lerp(flowT[i], flowT[i + 1], x - i); };

  // frost shell: crystals that creep up from the base
  const frostTex = ctex(1024, 1024, (q) => { q.fillStyle = '#000'; q.fillRect(0, 0, 1024, 1024); const r = rng(31); q.strokeStyle = 'rgba(255,255,255,0.95)';
    const branch = (x, y, a, len, w) => { if (len < 8) return; const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; q.lineWidth = w; q.beginPath(); q.moveTo(x, y); q.lineTo(x2, y2); q.stroke(); for (const s of [-1, 1]) branch(lerp(x, x2, 0.55), lerp(y, y2, 0.55), a + s * 1.05, len * 0.48, w * 0.7); branch(x2, y2, a + (r() - 0.5) * 0.4, len * 0.6, w * 0.75); };
    for (let i = 0; i < 230; i++) branch(r() * 1024, r() * 1024, r() * 6.28, 22 + r() * 52, 5); });
  frostTex.draw(); frostTex.tx.wrapS = frostTex.tx.wrapT = THREE.RepeatWrapping;
  const frostMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 0 }, uO: { value: 1 }, uMap: { value: frostTex.tx } },
    vertexShader: 'varying vec2 vUv; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vY=position.y; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float uH,uO; uniform sampler2D uMap; varying vec2 vUv; varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ float c=texture2D(uMap,vec2(vUv.x*4.0,vY*0.42)).r; float h=uH+c*0.5-0.25; float m=smoothstep(h,h-0.5,vY); float f=1.0-abs(dot(normalize(vN),normalize(vV)));
        float a=m*(0.22+c*0.8+pow(f,1.6)*0.6)*uO; gl_FragColor=vec4(mix(vec3(0.66,0.84,1.0),vec3(1.0),c),clamp(a,0.0,0.92)); }` });
  const frost = new THREE.Mesh(geo, frostMat); frost.scale.set(1.012, 1, 1.012); frost.renderOrder = 23; g.add(frost);
  const burstFrost = sparkle(g, 90, 0xdff3ff, 17, 0.14);

  const o = new THREE.Object3D(), warm = new THREE.Color(0xffd59a), cold = new THREE.Color(0x8fa9c4), eWarm = new THREE.Color(0xffa53d), eCold = new THREE.Color(0x3c5a7a);
  function update(t, st) {
    dial.rotation.y = dialAngle(t);
    const b = block(t), f = flow(t);
    const frozen = ease(t, K.frost1, 0.9) * 0.55 + ease(t, K.frost2, 0.8) * 0.45, thaw = ease(t, K.b3, 0.25);
    const cold01 = frozen * (1 - thaw);
    beadMat.color.copy(warm).lerp(cold, cold01); beadMat.emissive.copy(eWarm).lerp(eCold, cold01); beadMat.emissiveIntensity = 1.15 - cold01 * 0.6; glow.color.copy(beadMat.emissive); glow.intensity = 8 * (1 - cold01 * 0.6);
    const morph = st.netMorph; // beads hand over to the network in beat 4
    beads.forEach((d, i) => {
      const u = (((d.ph + f) % 1) + 1) % 1; let y, rad;
      if (u < 0.62) { y = 0.2 + (u / 0.62) * 3.0; rad = d.r * (radiusAt(y) - 0.14); }
      else { y = 3.2 + ((u - 0.62) / 0.38) * 2.6; rad = d.r * Math.min(0.56, radiusAt(Math.min(y, 3.6)) - 0.14) * (y > MOUTH ? 1 + (y - MOUTH) * 1.2 : 1); }
      const fx = Math.cos(d.a + u * 2.2) * rad, fz = Math.sin(d.a + u * 2.2) * rad;
      const bi = clamp(b * 1.6 - d.w * 0.6);
      const jit = (1 - cold01) * 0.025 * Math.sin(t * 3 + d.j);
      o.position.set(lerp(fx, d.px, bi), lerp(y, d.py, bi) + jit, lerp(fz, d.pz, bi));
      const fade = lerp(Math.min(u < 0.04 ? u / 0.04 : 1, clamp((MOUTH + 0.25 - y) / 0.5)), 1, bi);
      o.scale.setScalar(Math.max(0.0001, d.s * fade * (1 - morph * (i % 6 ? 1 : 0.35))));
      o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    frost.visible = t >= K.frost1 && t < K.b3 + 0.2;
    frostMat.uniforms.uH.value = ease(t, K.frost1, 0.8, EASE.premium) * 2.6 + ease(t, K.frost2, 0.8, EASE.premium) * 3.2;
    frostMat.uniforms.uO.value = 1 - thaw;
    burstFrost(t, K.b3, V(0, 3.2, 1.4), 4.2, 1.0);
  }
  return { g, update, block };
}
