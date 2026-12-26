// Renders a page that exposes window.render(t) and window.ready, over HTTP, on the GPU, with parallel workers.
//   node film.mjs scene/index.html --stills 1,4.2      PNG stills to out/
//   node film.mjs scene/index.html --sheet 24          contact sheet of N evenly spaced frames
//   node film.mjs scene/index.html --check             same t gives the same pixels in any order
//   node film.mjs scene/index.html --out out/film.mp4  full silent film   (--from s --to s for a part, --workers N)
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';
const a = process.argv.slice(2), page = a[0];
const opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const W = 1080, H = 1920, FPS = 30;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const root = process.cwd();
const srv = http.createServer(async (q, s) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root)) return s.writeHead(403).end();
  try { const b = await readFile(f); s.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }).end(b); } catch { s.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const url = `http://127.0.0.1:${srv.address().port}/${page}`;
const nv = { __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' };
const browsers = [];
async function open(useNv) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, env: { ...process.env, ...(useNv ? nv : {}) }, args: ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--font-render-hinting=none', '--force-color-profile=srgb'] });
  browsers.push(b);
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
  p.on('console', (m) => m.type() === 'error' && console.error('CONSOLE', m.text()));
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  await p.evaluate(() => window.ready.then(() => 0));
  return p;
}
async function shot(p, t, type = 'png') {
  await p.evaluate((t) => { window.render(t); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0)))); }, t);
  return p.screenshot({ type, ...(type === 'jpeg' ? { quality: 96 } : {}) });
}
await mkdir('out', { recursive: true });
try {
  if (a.includes('--stills') || a.includes('--sheet')) {
    const p = await open(true), D = await p.evaluate(() => window.VIDEO.duration);
    const n = +opt('sheet', 0), ts = n ? Array.from({ length: n }, (_, i) => +(((i + 0.5) * D) / n).toFixed(2)) : opt('stills').split(',').map(Number);
    const fs = [];
    for (const t of ts) { const f = `out/s_${t.toFixed(2).padStart(6, '0')}.png`; await writeFile(f, await shot(p, t)); fs.push(f); }
    if (n) { const c = 6; execFileSync('ffmpeg', ['-v', 'error', '-y', ...fs.flatMap((f) => ['-i', f]), '-filter_complex', fs.map((_, i) => `[${i}]scale=300:-1[v${i}]`).join(';') + ';' + fs.map((_, i) => `[v${i}]`).join('') + `concat=n=${n}:v=1,tile=${c}x${Math.ceil(n / c)}:padding=6[o]`, '-map', '[o]', '-frames:v', '1', 'out/sheet.png']); console.log('out/sheet.png', ts.join(' ')); }
    else console.log(fs.join('\n'));
  } else if (a.includes('--check')) {
    const p = await open(true), D = await p.evaluate(() => window.VIDEO.duration), ts = [0.1, 0.3, 0.5, 0.7, 0.9].map((x) => x * D), m = new Map();
    for (const t of ts) m.set(t, (await shot(p, t)).toString('base64'));
    let ok = true;
    for (const t of ts.reverse()) { const same = (await shot(p, t)).toString('base64') === m.get(t); ok &&= same; console.log(t.toFixed(2), same ? 'same' : 'DIFFERENT'); }
    process.exitCode = ok ? 0 : 1;
  } else {
    const n = +opt('workers', 3), ps = await Promise.all(Array.from({ length: n }, () => open(true)));
    const D = await ps[0].evaluate(() => window.VIDEO.duration), f0 = Math.round(+opt('from', 0) * FPS), f1 = Math.round(+opt('to', D) * FPS), out = opt('out', 'out/film.mp4');
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', FPS, '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const buf = new Map(); let next = f0, write = f0; const t0 = Date.now();
    await Promise.all(ps.map(async (p) => { while (next < f1) { const f = next++; buf.set(f, await shot(p, f / FPS, 'jpeg')); while (buf.has(write)) { ff.stdin.write(buf.get(write)); buf.delete(write++); if (write % 150 === 0) console.log(`${write}/${f1} ${((Date.now() - t0) / (write - f0)).toFixed(0)} ms/frame`); } } }));
    ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log(out, `${((Date.now() - t0) / 1000).toFixed(0)} s for ${f1 - f0} frames`);
  }
} finally { await Promise.all(browsers.map((b) => b.close())); srv.close(); }
