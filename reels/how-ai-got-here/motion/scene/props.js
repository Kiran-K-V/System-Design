// Modelled props shared by several beats.
import { THREE, group, mesh, std, phys, metal, card, textLine, slabGeo, RB, V, plate } from './kit.js';

const RULES = ['fever → rest', 'rain → umbrella', 'red → stop', 'error → retry', 'hot → cool', 'dark → lamp', 'late → call', 'low → order', 'ask → answer', 'new → add rule', 'bird → flies', 'penguin → ?'];
export const ruleFace = (i) => (g, W, H) => {
  g.fillStyle = '#ffd98a'; g.fillRect(0, 0, W, H); g.fillStyle = '#b86f08'; g.fillRect(0, 0, W * 0.035, H);
  const [a, b] = RULES[i % RULES.length].split(' → ');
  textLine(g, 'IF  ' + a, W * 0.52, H * 0.3, H * 0.32, '#2a1a02', W * 0.88); textLine(g, 'THEN  ' + b, W * 0.52, H * 0.72, H * 0.32, '#7a3f00', W * 0.88);
};
export const gold = () => phys(0xf2b83c, { metalness: 0.85, roughness: 0.22, envMapIntensity: 1.4 });

// graphics card: board, finned heatsink, shroud with two spinning fans, bracket, edge contacts. About 1.7 x 1.0.
export function gpu(parent) {
  const g = group(parent);
  mesh(slabGeo(1.72, 0.96, 0.08, 0.05), std(0x1d4a3a, { roughness: 0.5 }), g, 0, 0, -0.06);
  for (let i = 0; i < 24; i++) mesh(new THREE.BoxGeometry(0.022, 0.92, 0.14), metal(0xc9cfd8, 0.35), g, -0.78 + i * 0.068, 0, 0.04);
  mesh(slabGeo(1.66, 0.82, 0.1, 0.16, 0.03), std(0x262a34, { roughness: 0.35, metalness: 0.5 }), g, 0, 0, 0.15);
  const fans = [-0.42, 0.42].map((x) => {
    mesh(new THREE.CircleGeometry(0.34, 32), std(0x07080a, { roughness: 0.9 }), g, x, 0, 0.206);
    const fan = group(g, x, 0, 0.23);
    for (let i = 0; i < 9; i++) { const b = group(fan); b.rotation.z = (i / 9) * Math.PI * 2; const bl = mesh(slabGeo(0.2, 0.11, 0.015, 0.05, 0.004), std(0x9aa3b5, { roughness: 0.35, metalness: 0.4 }), b, 0.18, 0.03, 0); bl.rotation.x = 0.45; }
    mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 24), metal(0xa794ff, 0.25), fan).rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.345, 0.03, 10, 48), metal(0xdfe3ec, 0.2), g, x, 0, 0.23);
    return fan;
  });
  for (let i = 0; i < 14; i++) mesh(new THREE.BoxGeometry(0.06, 0.13, 0.03), gold(), g, -0.55 + i * 0.085, -0.54, -0.06);
  mesh(RB(0.07, 1.12, 0.3, 0.02), metal(0xb8bec9, 0.3), g, -0.89, 0, 0.02);
  g.userData.spin = (a) => fans.forEach((f) => (f.rotation.z = a));
  return g;
}
// small processor: substrate, lid and pins on two sides
export function chip(parent) {
  const g = group(parent);
  mesh(slabGeo(0.46, 0.46, 0.08, 0.05), std(0x1d4a3a), g);
  mesh(slabGeo(0.28, 0.28, 0.08, 0.04), metal(0xd6dae4, 0.22), g, 0, 0, 0.07);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(0.09, 0.035, 0.03), gold(), g, s * 0.26, -0.15 + i * 0.06, 0); mesh(new THREE.BoxGeometry(0.035, 0.09, 0.03), gold(), g, -0.15 + i * 0.06, s * 0.26, 0); }
  return g;
}
// ring round the neck with a name plate in front
export function neckRing(parent, color, hex, word, w = 1.9, fg = '#14100c') {
  const g = group(parent);
  const r = mesh(new THREE.TorusGeometry(0.86, 0.085, 14, 72), std(color, { emissive: color, emissiveIntensity: 0.45, roughness: 0.3 }), g); r.rotation.x = Math.PI / 2;
  const p = plate(g, word, w, 0.46, hex, fg); p.position.set(0, -0.06, 1.3); g.userData = { ring: r, plate: p };
  return g;
}
