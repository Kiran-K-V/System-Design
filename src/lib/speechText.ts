/**
 * What the read-aloud voice says for a lesson block, and which voice says it.
 * Prose is read in full. Things that only work on screen (code, tables, diagrams) become a short cue.
 */
import { sectionOf } from './readingPos';

export interface Speech {
  /** Short pieces, spoken in order. Empty means skip the block. */
  chunks: string[];
  /** Stop after this block, because the reader has something to answer. */
  waits: boolean;
}

/** Islands that ask a question. */
const DRILLS = new Set(['Quiz', 'Decide', 'Diagnose', 'Ballpark']);
/** Link lists. Nobody wants these read out. */
const SKIP_SECTION = /^(further reading|sources)$/i;
/** Chrome cuts off long utterances from its network voices, so no chunk is longer than this. */
const MAX_CHUNK = 200;

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** "1" to "one", up to 12. Anything else comes back as it is. */
export const numberWord = (text: string) => (/^\d{1,2}$/.test(text) && NUMBER_WORDS[Number(text)]) || text;

/**
 * A small whole number at the end of a phrase. The natural voice can read the full stop after a digit: "server 1." became "server one dot".
 * Prices, decimals, versions and dates such as "May 5, 2025" do not match.
 */
const CLOSING_NUMBER = /(?<=^|[\s("“])(\d|1[0-2])(?=[)"”]*(?:$|[.!?:;](?:\s|$)|,\s(?!\d{4}\b)))/g;

/** Written form to spoken form. Order matters: units and signs next to digits come first. */
const SPOKEN: [RegExp, string][] = [
  [/(\d)\s*–\s*(?=\d)/g, '$1 to '],
  [/[~≈]\s*(?=[$€£]?\d)/g, 'about '],
  [/(\d)\s*(?:µs|μs)\b/g, '$1 microseconds'],
  [/(\d)\s*ms\b/g, '$1 milliseconds'],
  [/\/s(?:ec)?\b/g, ' per second'],
  [/\s*×\s*/g, ' times '],
  [/\s*÷\s*/g, ' divided by '],
  [/\s*→\s*/g, ' to '],
  [/±\s*/g, 'plus or minus '],
  [/≥/g, ' at least '],
  [/≤/g, ' at most '],
  [/\s*−\s*/g, ' minus '],
  [/\bp(50|9\d+)\b/gi, 'P $1'],
  [/\bvs\b\.?/g, 'versus'],
  [/\be\.g\.,?/gi, 'for example'],
  [/\bi\.e\.,?/gi, 'that is'],
  [/\bkubectl\b/g, 'kube control'],
  [/\b[Kk]8s\b/g, 'Kubernetes'],
  [/\bnginx\b/gi, 'engine X'],
  [/\betcd\b/g, 'et-see-dee'],
  [/\bvLLM\b/g, 'V L L M'],
  [/\bmTLS\b/g, 'mutual TLS'],
  [/\bPostgreSQL\b/g, 'Postgres'],
  [/_+/g, ' '],
];

export const toSpoken = (text: string) =>
  SPOKEN.reduce((t, [from, to]) => t.replace(from, to), text)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(CLOSING_NUMBER, numberWord);

const splitSentences = (text: string): string[] =>
  'Segmenter' in Intl
    ? [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map((s) => s.segment.trim())
    : (text.match(/[^.!?]+[.!?]*/g) ?? [text]).map((s) => s.trim());

/** Split a long sentence at the last comma, semicolon, colon or space that fits. */
const splitLong = (s: string): string[] => {
  const out: string[] = [];
  while (s.length > MAX_CHUNK) {
    const head = s.slice(0, MAX_CHUNK);
    const punct = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': ')) + 1;
    const space = head.lastIndexOf(' ');
    const cut = punct > MAX_CHUNK / 3 ? punct : space > 0 ? space : MAX_CHUNK;
    out.push(s.slice(0, cut).trim());
    s = s.slice(cut).trim();
  }
  return [...out, s];
};

export const toChunks = (text: string): string[] =>
  text
    .split('\n')
    .map(toSpoken)
    .flatMap(splitSentences)
    .flatMap(splitLong)
    .filter((s) => /[\p{L}\p{N}]/u.test(s));

const CODE = 'pre, .expressive-code';
const TABLE = 'table, .table-wrap';
const CUES: [string, string][] = [
  [CODE, 'Code example on screen.'],
  [TABLE, 'Table on screen.'],
  ['.sd-math', 'Formula on screen.'],
  ['figure', 'Diagram on screen.'],
];

const HIDDEN = '[aria-hidden="true"], [data-speech-skip], svg, script, style, .sr-only';
/** Parts of a block whose own text is never spoken. */
export const NOT_READ = [HIDDEN, 'astro-island', ...CUES.map(([selector]) => selector)].join(', ');

const readable = (el: Element): string => {
  const copy = el.cloneNode(true) as HTMLElement;
  // The wrapper keeps the selectors below working when the block itself is the code or table.
  const box = document.createElement('div');
  box.append(copy);
  box.querySelectorAll(HIDDEN).forEach((n) => n.remove());
  // Labels laid out side by side have no space between them in the markup.
  box.querySelectorAll('.flex > span').forEach((n) => n.before(' '));
  for (const [selector, cue] of CUES) {
    box.querySelectorAll(selector).forEach((n) => n.replaceWith(`\n${cue}\n`));
  }
  // Source newlines are only spaces. Real breaks come from the elements.
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode as Text;
    if (!CUES.some(([, cue]) => n.data === `\n${cue}\n`)) n.data = n.data.replace(/\s+/g, ' ');
  }
  box.querySelectorAll('p, li, dt, dd, summary, h2, h3, h4').forEach((n) => {
    n.before('\n');
    n.after('\n');
  });
  return box.textContent ?? '';
};

const islandName = (el: Element): string => {
  try {
    return JSON.parse(el.getAttribute('opts') ?? '{}').name ?? '';
  } catch {
    return '';
  }
};

const islandSpeech = (el: Element): Speech => {
  const name = islandName(el);
  if (name === 'Quiz') return { chunks: ['Quiz on screen. Answer it, then press play.'], waits: true };
  if (DRILLS.has(name)) return { chunks: ['Your turn. Work through the exercise on screen, then press play.'], waits: true };
  const title = el.querySelector('figure[aria-label]')?.getAttribute('aria-label')?.split('. Use ')[0];
  return { chunks: toChunks(title ? `Diagram on screen: ${title}.` : 'Diagram on screen.'), waits: false };
};

/** Headings directly above a block belong to it. The first block also introduces the lesson. */
export const leadElements = (block: Element, first: boolean): Element[] => {
  const heads: Element[] = [];
  for (let n = block.previousElementSibling; n && /^H[2-4]$/.test(n.tagName); n = n.previousElementSibling) {
    heads.unshift(n);
  }
  if (first) {
    heads.unshift(...document.querySelectorAll('.lesson-article h1 [data-pagefind-meta], .lesson-article [data-lesson-summary]'));
  }
  return heads;
};

/** Join short sentences, so the voice has some context. A piece with no end mark is a heading and stays alone. */
const joinShort = (chunks: string[]): string[] =>
  chunks.reduce<string[]>((out, c) => {
    const last = out.at(-1);
    if (last && /[.!?:]["”’)]*$/.test(last) && last.length + c.length < MAX_CHUNK) out[out.length - 1] = `${last} ${c}`;
    else out.push(c);
    return out;
  }, []);

export function speechFor(block: Element, first: boolean): Speech {
  if (SKIP_SECTION.test(sectionOf(block) ?? '')) return { chunks: [], waits: false };
  const body = block.tagName === 'ASTRO-ISLAND' ? islandSpeech(block) : { chunks: toChunks(readable(block)), waits: false };
  return { ...body, chunks: joinShort([...leadElements(block, first).flatMap((el) => toChunks(el.textContent ?? '')), ...body.chunks]) };
}

/* ---- Voice choice ---- */

type Voice = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI' | 'localService' | 'default'>;

/** Best first. A voice takes the score of the first pattern its name matches. */
const VOICE_RANK: [RegExp, number][] = [
  [/espeak|\b(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i, 0],
  [/\bnatural\b/i, 100],
  [/\bpremium\b/i, 90],
  [/\benhanced\b/i, 80],
  [/\bgoogle\b/i, 70],
  [/\b(samantha|daniel|karen|moira|tessa)\b/i, 60],
];
const PLAIN = 40;

const norm = (lang: string) => lang.replace('_', '-').toLowerCase();

/** eSpeak lists each voice again for about 100 speaker variants, such as "English (America)+Adam espeak-ng". */
const VARIANT = /\+.*espeak/i;

/** English voices this device can use now, best first. */
export function rankVoices<V extends Voice>(voices: V[], locale: string, online: boolean): V[] {
  const wanted = norm(locale).startsWith('en-') ? norm(locale) : 'en-us';
  const score = (v: V) =>
    (VOICE_RANK.find(([p]) => p.test(v.name))?.[1] ?? PLAIN) + (norm(v.lang) === wanted ? 5 : norm(v.lang) === 'en-us' ? 3 : 0) + (v.default ? 1 : 0);
  return voices.filter((v) => /^en\b/.test(norm(v.lang)) && !VARIANT.test(v.name) && (online || v.localService)).sort((a, b) => score(b) - score(a));
}
