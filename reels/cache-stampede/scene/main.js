import { THREE, M, springAt, clamp } from 'kit';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeCaptions } from './captions.js';
import { makeClock } from './clock.js';
import { makeHall } from './hall.js';
import { makeLamp, makeVault } from './props.js';
import { makeCrowd } from './crowd.js';
import { makeCamera, pose } from './camera.js';
import { makeThreads, makeCards, makeGate, makeToken, makeLoop, makeTitle, makeSwitch } from './fx.js';
import { makeState } from './state.js';
const lines = await (await fetch('lines.json')).json(), K = makeClock(lines, (await (await fetch('film.json')).json()).duration), camAt = makeCamera(K), state = makeState(K);
const W = 1080, H = 1920, vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
let R, scene, cam, prev, rt, comp, dof, mb, fin, ups, caps, fill;
async function setup() {
  await document.fonts.load("700 60px 'LAT'", 'A0');
  R = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  R.setPixelRatio(1); R.setSize(W, H, false); R.localClippingEnabled = true; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x06080c); cam = new THREE.PerspectiveCamera(50, W / H, 0.12, 90); prev = cam.clone();
  const hall = makeHall(scene), lamp = makeLamp(scene, hall.br), vault = makeVault(scene, hall.br, hall.trim);
  // metal and glass reflect the hall itself
  { const s0 = state(0); hall.update(s0.hall); lamp(s0.lamp); vault(s0.vault); } hall.mir.visible = false; const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(scene, 0.015, 0.1, 90, { position: new THREE.Vector3(0, 4.5, 3) }).texture; scene.environmentIntensity = 0.75; hall.mir.visible = true;
  const crowd = makeCrowd(scene, K); fill = new THREE.PointLight(0xffcf9a, 0, 11, 1.3); scene.add(fill); ups = { hall, lamp, vault, crowd, threads: makeThreads(scene, crowd.P), cards: makeCards(scene), gate: makeGate(scene, hall.br), token: makeToken(scene), loop: makeLoop(scene), title: makeTitle(scene), sw: makeSwitch(scene, hall.br) };
  rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  comp = new EffectComposer(R, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType })); comp.addPass(new TexturePass(rt.texture));
  const lin = 'float ld(float d){ return .12*90./(90.-d*(90.-.12)); }';
  dof = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tD: { value: null }, focus: { value: 5 }, ap: { value: 0 } }, vertexShader: vs, fragmentShader: `uniform sampler2D tDiffuse,tD; uniform float focus,ap; varying vec2 vUv; ${lin}
    // one invalid pixel would turn the whole frame black in the bloom pass
    vec3 ok(vec3 c){ float t=c.r+c.g+c.b; return (t>=0.&&t<1e5)?c:vec3(0.); }
    float coc(float d){ return clamp(abs(1./focus-1./d)*focus*ap*30.,0.,20.); }
    void main(){ float d0=ld(texture2D(tD,vUv).r), c0=coc(d0); vec3 s=ok(texture2D(tDiffuse,vUv).rgb); float n=1.; for(int i=1;i<48;i++){ float r=sqrt(float(i)/48.)*20., a=float(i)*2.39996; vec2 q=vUv+vec2(cos(a),sin(a))*r/vec2(1080.,1920.); float d=ld(texture2D(tD,q).r), c=coc(d); if(d>d0) c=min(c,c0); float w=smoothstep(r-1.,r+1.,c); s+=min(ok(texture2D(tDiffuse,q).rgb),vec3(6.))*w; n+=w; } gl_FragColor=vec4(s/n,1.); }` });
  mb = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tD: { value: null }, inv: { value: new THREE.Matrix4() }, pvp: { value: new THREE.Matrix4() } }, vertexShader: vs, fragmentShader: `uniform sampler2D tDiffuse,tD; uniform mat4 inv,pvp; varying vec2 vUv;
    void main(){ vec4 w=inv*vec4(vec3(vUv,texture2D(tD,vUv).r)*2.-1.,1.); vec4 p=pvp*vec4(w.xyz/w.w,1.); vec2 v=vUv-(p.xy/p.w*.5+.5); if(p.w<=0.) v=vec2(0.); float l=length(v); v*=min(1.,.07/max(l,1e-5)); vec3 s=vec3(0.); for(int i=0;i<14;i++) s+=texture2D(tDiffuse,clamp(vUv+v*(float(i)/13.-.5),0.,1.)).rgb; gl_FragColor=vec4(s/14.,1.); }` });
  fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, f: { value: 0 }, rew: { value: 0 }, dark: { value: 0 } }, vertexShader: vs, fragmentShader: `uniform sampler2D tDiffuse; uniform float f,rew,dark; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+f)*43758.5453); }
    void main(){ vec2 c=vUv-.5; vec3 s=vec3(texture2D(tDiffuse,vUv+c*.012*rew).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-c*.012*rew).b); float l=dot(s,vec3(.3,.59,.11)); s=mix(s,s*vec3(.86,.98,1.16),(1.-smoothstep(0.,.45,l))*.6); s*=1.-.5*smoothstep(.35,.85,length(c*vec2(1.1,1.))); s+=(h(floor(vUv*vec2(1080.,1920.)))-.5)*.016; gl_FragColor=vec4(s*(1.-.9*dark),1.); }` });
  dof.uniforms.tD.value = mb.uniforms.tD.value = rt.depthTexture;
  comp.addPass(dof); comp.addPass(mb); comp.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.35, 0.5, 1.1)); comp.addPass(new OutputPass()); comp.addPass(fin);
  caps = makeCaptions(document.getElementById('cap'), lines, { springAt, clamp });
}
function render(t) {
  const [c, c0] = camAt(t, 1 / 60), s = state(t), u = ups;
  pose(cam, c); pose(prev, c0); u.hall.update(s.hall); u.lamp(s.lamp); u.vault(s.vault); u.crowd.update({ ...s.crowd, cam: c.p }); u.threads(s.threads); u.gate(...s.gate); u.loop(...s.loop); u.title(...s.title); u.sw(...s.sw);
  const hand = u.crowd.actor(s.actor, s.lamp.w); u.token(...s.token(hand)); u.cards(s.hero(hand), s.errors);
  fill.position.set(c.p.x + 1.2, 3.6, c.p.z - 0.4); fill.intensity = 16 * s.fill;
  dof.uniforms.focus.value = c.p.distanceTo(c.q); dof.uniforms.ap.value = c.ap;
  mb.uniforms.inv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); mb.uniforms.pvp.value.multiplyMatrices(prev.projectionMatrix, prev.matrixWorldInverse);
  fin.uniforms.dark.value = s.dark; fin.uniforms.f.value = Math.round(t * 30) % 97; fin.uniforms.rew.value = clamp((t - K.protects) / 0.1) * clamp((K.home - t) / 0.15);
  R.setRenderTarget(rt); R.render(scene, cam); R.setRenderTarget(null); comp.render(0); caps(t, s.dark);
}
M.stage({ fps: 30, duration: K.end, width: W, height: H, render, setup });
