// Context: chat bubbles flow, today's order is outside the glass, the order sheet slides into the slot.
import { THREE, group, mesh, std, phys, card, plate, ctex, textLine, burst, slabGeo, rrect, V, clamp, lerp, rng, pr, sp, ease, EASE, RB } from './kit.js';
import { neckRing } from './props.js';
import { MOUTH } from './bottle.js';

export const BOX_HOME = V(2.15, 4.35, 0.35);
export function orderBox(parent) {
  const g = group(parent), cardb = std(0xc9975e, { roughness: 0.85 }), dark = std(0x8d6436, { roughness: 0.9 });
  mesh(RB(1.2, 0.86, 0.95, 0.05), cardb, g);
  mesh(new THREE.BoxGeometry(0.2, 0.87, 0.96), std(0xe8d3a8, { roughness: 0.6 }), g);
  const label = card(g, 1.0, 0.52, { d: 0.03, r: 0.05, edge: 0xfffaf0, face: (q, W, H) => { q.fillStyle = '#fffaf0'; q.fillRect(0, 0, W, H); textLine(q, 'ORDER', W / 2, H * 0.26, H * 0.24, '#8a5a20'); textLine(q, 'today', W / 2, H * 0.67, H * 0.52, '#14100c'); } }); label.position.set(0, -0.02, 0.5);
  const lid = group(g, 0, 0.45, -0.48); mesh(RB(1.24, 0.07, 0.98, 0.02), dark, lid, 0, 0, 0.49);
  const done = card(g, 0.95, 0.36, { d: 0.02, r: 0.06, edge: 0xff5a2a, face: (q, W, H) => { q.fillStyle = '#fff1ea'; q.fillRect(0, 0, W, H); q.strokeStyle = '#d63d10'; q.lineWidth = 9; q.strokeRect(8, 8, W - 16, H - 16); textLine(q, 'DONE', W / 2, H * 0.55, H * 0.68, '#c43308'); } }); done.position.set(0, -0.03, 0.54); done.rotation.z = -0.12;
  g.userData = { lid, done };
  return g;
}

export default function beat5({ K, scene }) {
  const g = group(scene);
  // chat input bar in front of the shoulder
  const bar = group(g, 0, 2.55, 2.25);
  mesh(slabGeo(3.3, 0.72, 0.18, 0.36, 0.05), std(0xf6f8fa, { roughness: 0.35 }), bar);
  const tex = ctex(900, 180, (q) => { q.clearRect(0, 0, 900, 180); });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.6), new THREE.MeshBasicMaterial({ map: tex.tx, transparent: true, toneMapped: false })); face.position.z = 0.1; bar.add(face);
  let key = '';
  const typeBar = (n, cursor) => { const k = n + ':' + cursor; if (k === key) return; key = k; const q = tex.g; q.clearRect(0, 0, 900, 180); const full = 'write a reply'; textLine(q, n ? full.slice(0, n) : 'Message', 40, 94, 70, n ? '#101418' : '#8b949c', 660, 'left'); if (cursor) { const w = n ? q.measureText(full.slice(0, n)).width : 0; q.fillStyle = '#0e7f92'; q.fillRect(44 + w, 48, 8, 88); } q.fillStyle = '#22c3e6'; q.beginPath(); q.arc(810, 90, 62, 0, 7); q.fill(); q.strokeStyle = '#05252c'; q.lineWidth = 14; q.lineCap = 'round'; q.beginPath(); q.moveTo(810, 122); q.lineTo(810, 60); q.moveTo(784, 86); q.lineTo(810, 58); q.lineTo(836, 86); q.stroke(); tex.tx.needsUpdate = true; };
  // speech bubbles (tail bottom-left for replies, bottom-right for the person)
  const bubble = (mine, kind, color) => { const b = group(g); const w = 1.25, h = 0.72;
    card(b, w, h, { d: 0.12, r: 0.24, edge: color, face: (q, W, H) => { q.fillStyle = color; q.fillRect(0, 0, W, H); if (kind === '?') textLine(q, '?', W / 2, H * 0.55, H * 0.8, '#06262d'); else if (kind === 'ok') { q.strokeStyle = '#06401f'; q.lineWidth = H * 0.12; q.lineCap = 'round'; q.beginPath(); q.moveTo(W * 0.12, H * 0.52); q.lineTo(W * 0.2, H * 0.68); q.lineTo(W * 0.34, H * 0.34); q.stroke(); q.fillStyle = '#10342a'; [0.3, 0.52, 0.74].forEach((y, i) => q.fillRect(W * 0.42, H * y - 8, W * [0.46, 0.38, 0.28][i], 17)); } else { q.fillStyle = '#10343c'; [0.3, 0.52, 0.74].forEach((y, i) => q.fillRect(W * 0.14, H * y - 8, W * [0.72, 0.56, 0.4][i], 17)); } } });
    const tail = mesh(new THREE.ConeGeometry(0.13, 0.32, 4), std(color), b, (mine ? 1 : -1) * w * 0.3, -h / 2 - 0.08, 0); tail.rotation.z = Math.PI + (mine ? 0.5 : -0.5); return b; };
  const asks = [0, 1].map(() => bubble(true, 'text', '#e9fbff'));
  const replies = [0, 1].map(() => bubble(false, 'text', '#6fe0f4'));
  const unknown = [0, 1, 2].map(() => bubble(false, '?', '#6fe0f4'));
  const clean = bubble(false, 'ok', '#a6f2c4');
  const box = orderBox(g);
  const knockFx = burst(g, 16, 0xeafcff, 101, 0.07);
  // the empty slot shaped like a document
  const slot = group(g, 0, 4.32, 0.86);
  const slotTex = ctex(256, 320, (q) => { q.fillStyle = 'rgba(6,30,36,.55)'; q.beginPath(); q.roundRect(8, 8, 240, 304, 20); q.fill(); q.strokeStyle = '#7ff0ff'; q.lineWidth = 11; q.setLineDash([30, 18]); q.beginPath(); q.roundRect(10, 10, 236, 300, 20); q.stroke(); });
  const slotMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.34), new THREE.MeshBasicMaterial({ map: slotTex.tx, transparent: true, depthWrite: false, toneMapped: false })); slot.add(slotMesh); slotMesh.renderOrder = 24;
  const sheet = card(g, 1.0, 1.26, { d: 0.05, edge: 0xfffcf2, face: (q, W, H) => { q.fillStyle = '#fffcf2'; q.fillRect(0, 0, W, H); q.fillStyle = '#22c3e6'; q.fillRect(0, 0, W, H * 0.2); textLine(q, 'ORDER', W / 2, H * 0.105, H * 0.12, '#04222a'); textLine(q, 'today', W / 2, H * 0.33, H * 0.15, '#14100c'); q.fillStyle = '#5d574e'; [0.5, 0.61, 0.72, 0.83].forEach((y, i) => { q.fillRect(W * 0.12, H * y, W * [0.52, 0.42, 0.56, 0.36][i], 13); q.fillRect(W * 0.76, H * y, W * 0.12, 13); }); } });
  const lamp = new THREE.PointLight(0x55e6ff, 0, 6, 1.4); lamp.position.set(0, 4.3, 1.6); scene.add(lamp);
  const ring = neckRing(g, 0x22c3e6, '#22c3e6', 'CONTEXT', 1.75);
  const litFx = burst(g, 30, 0x9ff4ff, 103, 0.08);

  return (t) => {
    g.visible = t >= K.b5 - 0.12 && t < K.b6 + 0.15; const lit = ease(t, K.lit, 0.25) * (1 - ease(t, K.b6 - 0.2, 0.3)); lamp.intensity = lit * 9; if (!g.visible) return;
    // match cut: a word block stretches into the input bar
    const k = sp(t, K.b5 - 0.12, 'card'), leave = ease(t, K.b6 - 0.15, 0.3);
    bar.scale.set(lerp(0.3, 1, k) * (1 - leave), lerp(0.65, 1, Math.min(k, 1)) * (1 - leave) + 0.001, 1); bar.position.y = lerp(1.6, 2.55, Math.min(k, 1)) - leave;
    const n = Math.floor(13 * pr(t, K.typing - 0.1, 0.9)); const sent = t > K.typing + 1.0;
    typeBar(sent ? 0 : n, Math.floor(t * 2.4) % 2 === 0 || (n > 0 && n < 13));
    // questions go in, replies come out
    asks.forEach((b, i) => { const at = i ? K.typing + 1.0 : K.chatgpt, u = pr(t, at, 1.0); b.visible = u > 0 && u < 1;
      const e = EASE.move(u); b.position.set(lerp(i ? 0.9 : -0.9, 0, e), u < 0.55 ? lerp(3.0, 6.3, e / 0.6) : lerp(6.3, 4.4, (e - 0.6) / 0.4), lerp(2.2, 0.1, e)); b.scale.setScalar(Math.min(sp(t, at), 1.1) * (1 - clamp((u - 0.7) / 0.3))); });
    replies.forEach((b, i) => { const at = i ? K.typing + 1.55 : K.chatgpt + 0.95, u = sp(t, at, 'card'), out = ease(t, K.knock - 0.25, 0.35); b.visible = t >= at && out < 1;
      b.position.set((i ? 1.55 : -1.55) * Math.min(u, 1.05), lerp(MOUTH - 0.3, MOUTH + (i ? 0.95 : 0.5), u) + out * 2 + Math.sin(t * 2 + i) * 0.05, 0.4); b.scale.setScalar(Math.max(0.001, Math.min(u, 1.1) * (1 - out))); });
    // the order box knocks on the glass three times
    const bIn = sp(t, K.b5 + 1.2, 'card');
    let knock = 0; [0, 0.32, 0.64].forEach((d) => { const u = t - (K.knock + d); if (u > 0 && u < 0.32) knock = Math.max(knock, Math.sin((u / 0.32) * Math.PI)); });
    const near = ease(t, K.knock - 0.25, 0.3) * (1 - ease(t, K.sheet - 0.1, 0.4));
    box.visible = t >= K.b5 + 1.2;
    box.position.set(lerp(lerp(5.5, BOX_HOME.x, bIn), 1.36, knock * near), BOX_HOME.y + Math.sin(t * 2.1) * 0.05 * (1 - near), BOX_HOME.z);
    box.rotation.set(0, -0.25 * (1 - knock), -0.04 * knock); box.userData.done.visible = false;
    box.userData.lid.rotation.x = -2.1 * sp(t, K.sheet - 0.05, 'card') * (1 - ease(t, K.lit + 0.3, 0.4));
    [0, 0.32, 0.64].forEach((d, i) => { if (t >= K.knock + d + 0.16 && t < K.knock + d + 0.6) knockFx(t, K.knock + d + 0.16, V(0.78, 4.35, 0.9), 1.5, 0.4); else if (i === 0 && !(t >= K.knock + 0.16 && t < K.knock + 1.3)) knockFx(t, 1e9, V(), 1, 1); });
    // empty slot and puzzled replies
    const sk = sp(t, K.slot); slot.visible = t >= K.slot && t < K.lit;
    slot.scale.setScalar(Math.max(0.001, Math.min(sk, 1.1) * (1 + 0.05 * Math.sin((t - K.slot) * 7))));
    unknown.forEach((b, i) => { const at = K.unknown + i * 0.18, u = sp(t, at), out = ease(t, K.sheet + 0.1, 0.35); b.visible = t >= at && out < 1;
      b.position.set([-1.5, 0, 1.5][i] * Math.min(u, 1), lerp(MOUTH - 0.2, MOUTH + [0.55, 1.15, 0.55][i], u) + out * 2, 0.3); b.scale.setScalar(Math.max(0.001, Math.min(u, 1.1) * 0.85 * (1 - out))); b.rotation.z = [-1, 0, 1][i] * -0.18 + Math.sin(t * 5 + i) * 0.05; });
    // the sheet leaves the box, folds to a prompt card and slides in
    const rise = sp(t, K.sheet + 0.05, 'card'), slide = EASE.move(pr(t, K.slide - 0.15, 0.75));
    sheet.visible = t >= K.sheet + 0.05 && leave < 1;
    const sx = lerp(BOX_HOME.x, -0.9, Math.min(rise, 1)), sy = lerp(4.4, 6.5, rise);
    sheet.position.set(lerp(sx, 0, slide), lerp(sy, 4.32, slide) + Math.sin(slide * Math.PI) * 0.7, lerp(1.2, 0.84, slide));
    const fold = Math.sin(clamp(pr(t, K.slide - 0.45, 0.45)) * Math.PI);
    sheet.rotation.set(0, fold * 0.9, (1 - slide) * -0.14); sheet.scale.set(lerp(1.25, 1.04, slide) * (1 - 0.35 * fold), lerp(1.25, 1.04, slide), 1); sheet.scale.multiplyScalar(Math.max(0.001, Math.min(rise * 2, 1) * (1 + 0.14 * Math.sin(pr(t, K.lit, 0.35) * Math.PI)) * (1 - leave)));
    litFx(t, K.lit, V(0, 4.35, 1), 3, 0.8);
    const c = sp(t, K.lit + 0.25, 'card'); clean.visible = t >= K.lit + 0.25 && t < K.b6 - 0.05;
    clean.position.set(0, lerp(MOUTH - 0.2, MOUTH + 1.3, c), 0.4); clean.scale.setScalar(Math.max(0.001, Math.min(c, 1.08) * 1.35));
    const rk = sp(t, K.lit); ring.visible = t >= K.lit && leave < 1; ring.position.y = 3.55; ring.scale.setScalar(Math.max(0.001, lerp(1.9, 1, Math.min(rk, 1.08)) * (1 - leave)));
  };
}
