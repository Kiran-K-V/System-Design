// node scene/export-cues.mjs  -> scene/cues.json, from the same constants as the picture.
import { readFileSync, writeFileSync } from 'node:fs';
import { makeTiming, makeCues } from './timing.js';
const here = new URL('.', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, here), 'utf8'));
const T = makeTiming(read('lines.json'), read('film.json').duration);
const cues = makeCues(T);
writeFileSync(new URL('cues.json', here), '[\n' + cues.map((c) => '  ' + JSON.stringify(c)).join(',\n') + '\n]\n');
console.log(cues.length, 'cues');
