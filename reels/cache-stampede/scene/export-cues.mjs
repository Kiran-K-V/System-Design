// node scene/export-cues.mjs  -> scene/cues.json, from the same clock as the picture.
import { readFileSync, writeFileSync } from 'node:fs';
import { makeClock, makeCues } from './clock.js';
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')), K = makeClock(read('lines.json'), read('film.json').duration), cues = makeCues(K);
writeFileSync(new URL('cues.json', import.meta.url), '[\n' + cues.map((c) => '  ' + JSON.stringify(c)).join(',\n') + '\n]\n');
writeFileSync(new URL('marks.json', import.meta.url), JSON.stringify({ down: K.down, l2: K.l2, protects: K.protects, home: K.home, gone: K.gone, l8: K.l8, surge: K.surge, l13: K.l13, every: K.every, off: K.off, l17: K.l17 }) + '\n');
console.log(cues.length, 'cues');
