// Big year / keyword lettering behind the bottle, held at a fixed screen position.
import { bigText, sp, ease, clamp } from './kit.js';
export function makeHeadlines({ K, set }) {
  const defs = [
    ['1980s', K.harden, K.b2, '#ff6b6d', '#7c2b2e', 540, 320, 170],
    ['1956', K.b2 + 0.1, K.newRule - 0.1, '#ffbe45', '#80540d', 540, 315, 160],
    ['1980s', K.newRule - 0.05, K.l6, '#ffbe45', '#80540d', 222, 320, 74],
    ['AI WINTER', K.winter, K.b3, '#e4f5ff', '#4f7896', 540, 315, 118],
    ['1990s', K.b3 + 0.35, K.dict + 0.1, '#53dd98', '#1b6b43', 540, 302, 122],
    ['2012', K.b4 + 0.15, K.y2017, '#b3a2ff', '#4a3a9c', 540, 320, 155, [K.trophy - 0.55, 245, 320, 100]],
    ['2017', K.y2017 + 0.05, K.shoot, '#b3a2ff', '#4a3a9c', 250, 305, 110],
    ['2022', K.b5 + 0.15, K.b6, '#4adcf5', '#14707f', 540, 315, 160, [K.chatgpt - 0.1, 235, 320, 95]],
    ['2023', K.b6 + 0.15, K.chain, '#ff9a6b', '#8f3d1c', 225, 320, 84],
  ].map(([txt, a, b, c, s, x, y, size, mv]) => { const o = bigText(set.camera, txt, c, s); return { o, a, b, x, y, size, mv }; });
  return (t) => defs.forEach(({ o, a, b, x, y, size, mv }) => {
    if (mv) { const u = ease(t, mv[0], 0.6); x += (mv[1] - x) * u; y += (mv[2] - y) * u; size += (mv[3] - size) * u; }
    const out = ease(t, b - 0.2, 0.2); o.visible = t >= a && out < 1; if (!o.visible) return;
    const k = sp(t, a, 'card'); set.place(o, x, y - (1 - k) * 90 - out * 120, size * (1 - out * 0.5) * clamp(0.4 + k * 0.6, 0, 1.2) / o.userData.capH, 4);
    o.rotation.y = (1 - k) * 1.2 + 0.06 * Math.sin(t * 0.8);
  });
}
