import { THREE, rng } from 'kit';
// Tiling fractal noise, 0..1. fx and fy are the base cell counts, so unequal values give streaks.
export function noise(size, fx, fy, oct, seed) {
  const out = new Float32Array(size * size); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++) {
    const nx = fx << o, ny = fy << o, r = rng(seed + o * 101), g = Float32Array.from({ length: nx * ny }, r);
    for (let y = 0; y < size; y++) { const v = (y / size) * ny, y0 = v | 0; let b = v - y0; b = b * b * (3 - 2 * b); const r0 = (y0 % ny) * nx, r1 = ((y0 + 1) % ny) * nx;
      for (let x = 0; x < size; x++) { const u = (x / size) * nx, x0 = u | 0; let a = u - x0; a = a * a * (3 - 2 * a); const x1 = (x0 + 1) % nx, xx = x0 % nx;
        out[y * size + x] += amp * ((g[r0 + xx] * (1 - a) + g[r0 + x1] * a) * (1 - b) + (g[r1 + xx] * (1 - a) + g[r1 + x1] * a) * b); } }
    sum += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
export function canvasTex(size, px, color = false, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const [r, gg, b] = px(i, i % size, (i / size) | 0); im.data[i * 4] = r; im.data[i * 4 + 1] = gg; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const grey = (v) => { v = Math.max(0, Math.min(255, v)); return [v, v, v]; };
const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, k)));
// Veined stone, cut into slabs with a dark joint.
export function stone(base, vein, seed, rx, ry, slabs = 2) {
  const S = 1024, a = noise(S, 4, 4, 6, seed), b = noise(S, 3, 3, 6, seed + 7), f = noise(S, 64, 64, 2, seed + 3), joint = (x, y) => { const s = S / slabs, dx = Math.min(x % s, s - (x % s)), dy = Math.min(y % s, s - (y % s)); return Math.min(dx, dy) < 2.5; };
  const v = (i) => Math.pow(1 - Math.min(1, Math.abs(a[i] - b[i]) * 9), 6);
  const map = canvasTex(S, (i, x, y) => joint(x, y) ? base.map((q) => q * 0.35) : mixc(base.map((q) => q * (0.72 + 0.4 * a[i] + 0.14 * f[i])), vein, v(i) * 0.75), true, rx, ry);
  const rough = canvasTex(S, (i, x, y) => grey(joint(x, y) ? 230 : 70 + 150 * b[i] + 30 * f[i]), false, rx, ry);
  const bump = canvasTex(S, (i, x, y) => grey(joint(x, y) ? 0 : 170 + 50 * f[i] + 30 * a[i]), false, rx, ry);
  return { map, roughnessMap: rough, bumpMap: bump };
}
// Brushed steel with worn paint and rust. Streaks follow u.
export function steel(seed, rx = 1, ry = 1, wear = 0.55) {
  const S = 1024, s = noise(S, 3, 256, 3, seed), p = noise(S, 14, 14, 6, seed + 9), r = noise(S, 22, 22, 5, seed + 21);
  const bare = (i) => Math.max(0, Math.min(1, (p[i] - wear) * 7)), rust = (i) => Math.max(0, Math.min(1, (r[i] - 0.62) * 7));
  return {
    map: canvasTex(S, (i) => mixc(mixc([62, 76, 84].map((q) => q * (0.7 + 0.6 * r[i])), grey(70 + 80 * s[i]), bare(i) * 0.7), [84, 46, 26], rust(i) * 0.7), true, rx, ry),
    roughnessMap: canvasTex(S, (i) => grey(70 + 90 * s[i] + 50 * r[i] + 70 * rust(i)), false, rx, ry),
    metalnessMap: canvasTex(S, (i) => grey(255 * (0.55 + 0.4 * bare(i)) * (1 - 0.8 * rust(i))), false, rx, ry),
    bumpMap: canvasTex(S, (i) => grey(110 + 50 * s[i] - 50 * bare(i) + 50 * rust(i) * p[i]), false, rx, ry),
  };
}
export function brass(seed) {
  const S = 512, s = noise(S, 2, 128, 3, seed), p = noise(S, 4, 4, 5, seed + 2);
  return { map: canvasTex(S, (i) => mixc([206, 150, 74], [78, 58, 36], (p[i] - 0.5) * 3.4), true), roughnessMap: canvasTex(S, (i) => grey(50 + 70 * s[i] + 120 * Math.max(0, p[i] - 0.45))), bumpMap: canvasTex(S, (i) => grey(128 + 50 * s[i])) };
}
export function wool(seed) {
  const S = 512, n = noise(S, 90, 90, 2, seed), m = noise(S, 5, 5, 4, seed + 1);
  return { map: canvasTex(S, (i, x, y) => grey(170 + 60 * m[i] - 40 * n[i] + (((x + y) >> 3) & 1 ? 12 : -12)), true, 3, 2), bumpMap: canvasTex(S, (i, x, y) => grey(120 * n[i] + (((x + y) >> 2) & 1 ? 90 : 40)), false, 3, 2) };
}
