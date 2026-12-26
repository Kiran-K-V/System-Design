/**
 * Where on the page each spoken piece is, so the voice can mark it.
 * Spoken text is not the page text ("p99" becomes "P 99"), so the pieces are matched to the page word by word, in order.
 */
import { NOT_READ, leadElements, numberWord } from './speechText';

interface Word {
  text: string;
  node: Text;
  start: number;
  end: number;
}

/** How far ahead a spoken word may be found. Small, so one odd word cannot pull the match down the page. */
const LOOKAHEAD = 5;

const wordsOf = (text: string) => [...text.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)];

const pageWords = (roots: Element[]): Word[] => {
  const out: Word[] = [];
  for (const root of roots) {
    if (root.matches(NOT_READ)) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (node.parentElement?.closest(NOT_READ)) continue;
      for (const m of wordsOf(node.data)) out.push({ text: m[0], node, start: m.index, end: m.index + m[0].length });
    }
  }
  return out;
};

/** One range per piece. Null when the piece is not on the page, such as "Table on screen." */
export function rangesFor(block: Element, first: boolean, pieces: string[]): (Range | null)[] {
  const page = pageWords([...leadElements(block, first), block]);
  let from = 0;
  return pieces.map((piece) => {
    const spoken = wordsOf(piece);
    let at = from;
    let start: Word | undefined;
    let end: Word | undefined;
    let hits = 0;
    for (const [text] of spoken) {
      const i = page.slice(at, at + LOOKAHEAD).findIndex((w) => w.text === text || numberWord(w.text) === text);
      if (i < 0) continue;
      end = page[at + i];
      start ??= end;
      at += i + 1;
      hits++;
    }
    if (!start || !end || hits < spoken.length / 2) return null;
    from = at;
    const range = document.createRange();
    range.setStart(start.node, start.start);
    range.setEnd(end.node, end.end + (/^[.,!?:;)\]”’"%]*/.exec(end.node.data.slice(end.end))?.[0].length ?? 0));
    return range;
  });
}
