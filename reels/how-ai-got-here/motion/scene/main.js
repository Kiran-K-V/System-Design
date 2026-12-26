import { THREE, M, pr, springAt, clamp, burst } from './kit.js';
import { makeTiming } from './timing.js';
import { makeSet } from './set.js';
import { makeBottle } from './bottle.js';
import { makeCaptions } from './captions.js';
import beat1 from './beat1.js';
import beat2 from './beat2.js';
import beat3 from './beat3.js';
import beat4 from './beat4.js';
import beat5 from './beat5.js';
import beat6 from './beat6.js';
import beat7 from './beat7.js';
import { makeHeadlines } from './headlines.js';

const T = makeTiming(await (await fetch('lines.json')).json(), (await (await fetch('film.json')).json()).duration);
let ctx, updates;
async function setup() {
  await Promise.all(["700 60px 'ML'", "700 60px 'LAT'"].map((f) => document.fonts.load(f, 'AZ09അ')));
  const set = makeSet(document.getElementById('gl'), T.K);
  const bottle = makeBottle(set.scene, T.K, burst);
  ctx = { T, K: T.K, set, scene: set.scene, bottle };
  const beats = [beat1, beat2, beat3, beat4, beat5, beat6, beat7].map((b) => b(ctx));
  const heads = makeHeadlines(ctx);
  const caps = makeCaptions(document.getElementById('cap'), T.lines, { pr, springAt, clamp });
  updates = { beats, heads, caps };
  // compile every material once so no frame pays for it later
  set.frame(0); set.scene.traverse((o) => { o.userData.v = o.visible; o.visible = true; }); set.R.compile(set.scene, set.camera); set.scene.traverse((o) => { o.visible = o.userData.v; });
}
function render(t) {
  const { set, bottle } = ctx;
  set.frame(t);
  const st = { netMorph: 0 };
  updates.beats.forEach((u) => u(t, st));
  bottle.update(t, st);
  updates.heads(t);
  updates.caps(t);
  set.R.render(set.scene, set.camera);
}
M.stage({ fps: 30, duration: T.DUR, width: 1080, height: 1920, render, setup });
