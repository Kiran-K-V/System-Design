/**
 * Resume where you left off.
 * Saves the block under the reading line per lesson, and offers a jump back on the next visit.
 * A link to `<lesson>#continue` jumps straight there (the home page "Continue" strip uses it).
 */
import { onPage, once } from './page';
import { blockAtLine, proseBlocks, readAllPos, scrollToBlock, sectionOf, writePos, type SavedPos } from './readingPos';

/** Below this share read, there is nothing worth resuming. At or above DONE_PCT, the lesson counts as read through. */
const MIN_PCT = 5;
const DONE_PCT = 95;

let lessonId = '';
let blocks: HTMLElement[] = [];
/** The saved spot the reader has not acted on yet. Saving waits until they pass it, so a glance at the top does not erase it. */
let pending: SavedPos | null = null;
let timer = 0;

const card = () => document.getElementById('resume-card');

const hideCard = () => {
  const c = card();
  if (c) c.hidden = true;
  pending = null;
};

const save = () => {
  timer = 0;
  if (!lessonId || !blocks.length) return;
  const b = blockAtLine(blocks);
  if (!b) return;
  const i = blocks.indexOf(b);
  if (pending && i < pending.block) return;
  if (pending) hideCard();
  const pct = Math.round(((i + 1) / blocks.length) * 100);
  if (pct >= DONE_PCT) writePos(lessonId, null);
  else if (pct >= MIN_PCT) writePos(lessonId, { block: i, pct, section: sectionOf(b), at: Date.now() });
};

const jump = (pos: SavedPos, behavior: ScrollBehavior) => {
  const b = blocks[Math.min(pos.block, blocks.length - 1)];
  hideCard();
  if (b) scrollToBlock(b, behavior);
};

// Bound once per session: these look the page up fresh, so they survive client-router swaps.
addEventListener(
  'scroll',
  () => {
    if (lessonId && !timer) timer = window.setTimeout(save, 600);
  },
  { passive: true },
);

export function initResume() {
  const prose = document.querySelector<HTMLElement>('article .prose');
  const id = document.getElementById('complete-btn')?.dataset.id;
  clearTimeout(timer);
  timer = 0;
  lessonId = '';
  blocks = [];
  pending = null;
  if (!prose || !id) return;
  lessonId = id;
  blocks = proseBlocks(prose);

  const saved = readAllPos()[id];
  if (!saved || saved.pct < MIN_PCT || saved.pct >= DONE_PCT || saved.block >= blocks.length) return;
  pending = saved;

  if (location.hash === '#continue') {
    history.replaceState(history.state, '', location.pathname + location.search);
    // Wait a frame so layout (fonts, islands) settles before measuring.
    requestAnimationFrame(() => jump(saved, 'auto'));
    return;
  }

  const c = card();
  if (!c) return;
  c.querySelector('[data-f="section"]')!.textContent = saved.section ?? 'your last paragraph';
  c.querySelector('[data-f="pct"]')!.textContent = `${saved.pct}% read`;
  c.hidden = false;
  if (once(c)) {
    c.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-resume]')?.dataset.resume;
      if (action === 'go' && pending) jump(pending, 'smooth');
      else if (action === 'dismiss') hideCard();
    });
  }
}

onPage(initResume);
