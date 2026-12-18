/**
 * Where the reader is in a lesson.
 * A lesson is a list of blocks: the direct children of `.prose`, minus headings.
 * Focus mode and resume both use the block under a reading line at 40% of the viewport height.
 */

export const READING_LINE = 0.4;
export const POS_KEY = 'sd-pos';

export interface SavedPos {
  /** Index into proseBlocks(). */
  block: number;
  /** Share of the lesson read, 0 to 100. */
  pct: number;
  /** Title of the nearest heading above the block, if any. */
  section?: string;
  at: number;
}

/**
 * Lesson blocks in reading order: the direct `.prose` children, minus headings.
 * A widget sits in a display:contents <astro-island>, so the island is the block and its first child is the box to measure.
 * Markers go on the block, never on a widget root: React owns that node, and an attribute added before hydration is a mismatch.
 */
export function proseBlocks(prose: Element): HTMLElement[] {
  return [...prose.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !/^H[1-6]$/.test(c.tagName) && rectOf(c).height > 0);
}

/** Screen box of a block. Looks the island child up fresh, since hydration may replace it. */
export function rectOf(block: Element): DOMRect {
  const box = block.tagName === 'ASTRO-ISLAND' ? block.firstElementChild : block;
  return (box ?? block).getBoundingClientRect();
}

/** The block under the reading line, or the nearest one. */
export function blockAtLine(blocks: HTMLElement[]): HTMLElement | null {
  const y = innerHeight * READING_LINE;
  let best: HTMLElement | null = null;
  let gap = Infinity;
  for (const b of blocks) {
    const r = rectOf(b);
    if (r.top <= y && r.bottom >= y) return b;
    const d = Math.min(Math.abs(r.top - y), Math.abs(r.bottom - y));
    if (d < gap) {
      gap = d;
      best = b;
    }
  }
  return best;
}

/** Nearest h2 or h3 above a block, walking back through the prose flow. */
export function sectionOf(el: Element): string | undefined {
  for (let n = el.previousElementSibling; n; n = n.previousElementSibling) {
    if (/^H[23]$/.test(n.tagName)) return n.textContent?.trim() || undefined;
  }
  return undefined;
}

/** Scroll so a block's top sits just above the reading line. */
export function scrollToBlock(el: Element, behavior: ScrollBehavior = 'smooth') {
  scrollTo({ top: scrollY + rectOf(el).top - innerHeight * (READING_LINE - 0.05), behavior });
}

export function readAllPos(): Record<string, SavedPos> {
  try {
    return JSON.parse(localStorage.getItem(POS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function writePos(id: string, pos: SavedPos | null) {
  const all = readAllPos();
  if (pos) all[id] = pos;
  else delete all[id];
  // Keep the newest 50 lessons so the entry never grows without bound.
  const kept = Object.entries(all)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, 50);
  try {
    localStorage.setItem(POS_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {}
}
