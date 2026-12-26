import { THREE, std, mesh, ctex, V, clamp, lerp, ease, EASE } from './kit.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const FLOOR = -0.42, FOV = 26;
const TAN = Math.tan((FOV * Math.PI) / 360), FPX = 960 / TAN;

export function makeSet(canvas, K) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  R.setPixelRatio(2); R.setSize(1080, 1920, false); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 0.5, 200); scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xfff3e6, 0x302826, 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0dd, 1.9); sun.position.set(-6, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 11, bottom: -7, near: 2, far: 40 }); sun.target.position.set(0, 2, 0); scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xffffff, 1.4); rim.position.set(8, 6, -6); scene.add(rim);
  const spot = new THREE.SpotLight(0xffe9b8, 0, 40, 0.16, 0.6, 0); spot.position.set(0, 15, 8); spot.target.position.set(0, 4.2, 0); scene.add(spot, spot.target);

  // cyclorama: one seamless sweep from floor to wall
  const geo = new THREE.PlaneGeometry(60, 70, 60, 110), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const s = p.getY(i) + 35, rad = 10, zFront = 18, zBend = -5, a = zFront - zBend; let y, z;
    if (s < a) { z = zFront - s; y = 0; } else if (s < a + (rad * Math.PI) / 2) { const an = (s - a) / rad; z = zBend - rad * Math.sin(an); y = rad * (1 - Math.cos(an)); } else { z = zBend - rad; y = rad + (s - a - (rad * Math.PI) / 2); }
    p.setXYZ(i, p.getX(i), y + FLOOR, z); uv.setXY(i, p.getX(i) / 60 + 0.5, s / 70);
  }
  geo.computeVertexNormals();
  // soft light pool painted into the sweep behind the bottle
  const tone = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = 1 + 0.5 * Math.exp(-((p.getX(i) / 7) ** 2) - ((p.getY(i) - 4.5) / 6) ** 2); tone.fill(v, i * 3, i * 3 + 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  const cycMat = std(0x3a2224, { roughness: 0.92, metalness: 0, envMapIntensity: 0.35, vertexColors: true });
  const cyc = new THREE.Mesh(geo, cycMat); cyc.receiveShadow = true; scene.add(cyc);
  const blob = ctex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ map: blob.tx, transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = FLOOR + 0.01; scene.add(contact);

  // vignette, drawn in clip space so the framing offset does not move it
  const vig = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    fragmentShader: 'varying vec2 vUv; void main(){ vec2 d=(vUv-vec2(0.5,0.6))/vec2(0.85,0.62); gl_FragColor=vec4(0.0,0.0,0.0,0.42*smoothstep(0.5,1.0,length(d))); }' }));
  vig.renderOrder = 99; vig.frustumCulled = false; scene.add(vig);

  // tint per beat, blended over 0.6 s
  const tints = [[0, 0x472427], [K.b2, 0x4a361c], [K.frost1, 0x22384a], [K.b3, 0x1d3f2f], [K.b4, 0x2e2650], [K.b5, 0x143c45], [K.b6, 0x4a2a1a], [K.b7, 0x3e3624]].map(([t, c]) => [t, new THREE.Color(c)]);
  const col = new THREE.Color();

  // camera: framing keys [time, move seconds, focusY, screenY of focus, pixels per unit, yaw]
  const V0 = [0, 0, 4.3, 522, 136, 0.0];
  const keys = [V0,
    [K.l2 - 0.2, 0.9, 4.45, 660, 176, -0.07], [K.flip, 1.3, 4.2, 600, 158, 0.08], [K.tug, 1.6, 4.2, 660, 200, -0.04],
    [K.b2 - 0.2, 0.9, 4.6, 610, 140, 0.1], [K.newRule - 0.2, 0.9, 5.0, 630, 128, -0.07], [K.l6 - 0.1, 0.8, 4.4, 640, 165, 0.05], [K.frost1 - 0.3, 1.1, 3.6, 700, 128, -0.06],
    [K.b3, 1.0, 4.6, 610, 136, 0.06], [K.dict, 0.8, 4.8, 640, 150, -0.08], [K.pour, 0.9, 4.9, 640, 134, 0.06], [K.label - 0.3, 1.0, 4.4, 640, 182, -0.05],
    [K.b4, 1.2, 3.6, 765, 140, 0.07], [K.sums - 0.3, 1.0, 4.4, 630, 180, -0.05], [K.y2017 - 0.1, 0.9, 4.6, 650, 160, 0.06], [K.lift - 0.2, 0.9, 5.7, 640, 128, -0.02], [K.split - 0.2, 0.9, 4.3, 660, 140, -0.09], [K.swell - 0.2, 1.1, 3.4, 720, 132, 0.04], [K.compute - 0.3, 0.8, 4.2, 660, 158, -0.03],
    [K.b5 - 0.1, 1.0, 4.2, 650, 140, 0.06], [K.knock - 0.3, 0.8, 4.4, 640, 146, -0.1], [K.sheet - 0.1, 0.9, 4.5, 640, 170, -0.02],
    [K.b6 - 0.1, 1.0, 4.6, 640, 142, 0.07], [K.chain - 0.1, 1.0, 4.6, 720, 122, -0.06], [K.irreversible - 0.2, 0.7, 4.6, 720, 132, 0.0], [K.evals - 0.2, 0.9, 4.6, 720, 126, 0.06],
    [K.b7, 1.6, 4.9, 640, 126, -0.05], [K.collapse - 0.1, 1.2, 4.3, 630, 182, 0.02], [K.loop, 1.0, 4.3, 620, 140, 0.0],
  ];
  const cur = { sy: 560, ppu: 142, dist: 0 };
  function frame(t) {
    let fy = V0[2], sy = V0[3], ppu = V0[4], yaw = V0[5];
    for (let i = 1; i < keys.length; i++) { const k = keys[i], u = EASE.move(clamp((t - k[0]) / k[1])); fy = lerp(fy, k[2], u); sy = lerp(sy, k[3], u); ppu = lerp(ppu, k[4], u); yaw = lerp(yaw, k[5], u); }
    yaw += 0.028 * Math.sin(t * 0.55); ppu *= 1 + 0.014 * Math.sin(t * 0.9);
    const dist = 960 / ppu / TAN, pitch = 0.1;
    camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), fy + dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch));
    sy -= 44; camera.lookAt(0, fy, 0); camera.setViewOffset(1080, 1920, 0, 960 - sy, 1080, 1920); camera.updateMatrixWorld();
    Object.assign(cur, { sy, ppu, dist });
    col.copy(tints[0][1]); for (let i = 1; i < tints.length; i++) col.lerp(tints[i][1], clamp((t - tints[i][0] + 0.1) / 0.6));
    cycMat.color.copy(col); scene.background = col;
    const lockOn = ease(t, K.collapse, 0.8) * (1 - 0.45 * ease(t, K.end - 1.6, 1.4));
    spot.intensity = lockOn * 4.5; sun.intensity = 1.9 - lockOn * 0.8; cycMat.color.multiplyScalar(1 - lockOn * 0.3);
  }
  // Place an object behind the bottle at a fixed screen position (camera space). size = height in screen px.
  function place(obj, sx, sy, size, depth = 6) {
    const D = cur.dist + depth; obj.position.set(((sx - 540) * D) / FPX, (-(sy - cur.sy) * D) / FPX, -D); obj.scale.setScalar(Math.max(0.0001, (size * D) / FPX));
  }
  return { R, scene, camera, frame, place };
}
