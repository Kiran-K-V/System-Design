/**
 * Focus reading on lesson pages.
 * On: the site chrome hides, the text grows, and every block except the one being read dims.
 * The reader sets the pace: scroll, click a block, press j / k, or use the bottom bar. `f` toggles, Escape exits.
 * The active block is the one under a reading line at 40% of the viewport height.
 * State lives on <html data-focus>; Layout.astro sets it before first paint and carries it across page swaps.
 */
import { onPage, once } from './page';

const KEY = 'sd-focus';
const SIZE_KEY = 'sd-focus-size';
const SIZES = [1, 1.12, 1.25, 1.4, 1.55];
const DEFAULT_SIZE = 1.12;
const LINE = 0.4;
const root = document.documentElement;

let blocks: HTMLElement[] = [];
let active: HTMLElement | null = null;
let frame = 0;

/** The element before a block in the prose flow, looking past an island wrapper. */
const lead = (el: Element) => (el.parentElement?.tagName === 'ASTRO-ISLAND' ? el.parentElement : el).previousElementSibling;

const isOn = () => root.dataset.focus === '1';
const hasLesson = () => !!document.getElementById('focus-btn');

const paintProgress = () => {
  const fill = document.getElementById('fm-fill');
  const count = document.getElementById('fm-count');
  if (!fill || !count || !blocks.length) return;
  const i = active ? blocks.indexOf(active) : 0;
  const pct = Math.round(((i + 1) / blocks.length) * 100);
  fill.style.transform = `scaleX(${pct / 100})`;
  count.textContent = `${pct}%`;
};

const setActive = (el: HTMLElement | null) => {
  if (el === active) return;
  active?.classList.remove('is-focus');
  if (active) lead(active)?.classList.remove('is-focus-lead');
  active = el;
  if (!el) return;
  el.classList.add('is-focus');
  // A heading stays lit with the block it introduces.
  const prev = lead(el);
  if (prev && /^H[2-4]$/.test(prev.tagName)) prev.classList.add('is-focus-lead');
  paintProgress();
};

const pick = () => {
  frame = 0;
  if (!isOn() || !blocks.length) return;
  const y = innerHeight * LINE;
  let best = blocks[0];
  let gap = Infinity;
  for (const b of blocks) {
    const r = b.getBoundingClientRect();
    if (r.top <= y && r.bottom >= y) {
      best = b;
      break;
    }
    const d = Math.min(Math.abs(r.top - y), Math.abs(r.bottom - y));
    if (d < gap) {
      gap = d;
      best = b;
    }
  }
  setActive(best);
};

const schedule = () => {
  if (!frame) frame = requestAnimationFrame(pick);
};

const size = () => parseFloat(getComputedStyle(root).getPropertyValue('--fm-scale')) || DEFAULT_SIZE;

const resize = (step: 1 | -1) => {
  const i = SIZES.findIndex((s) => s >= size() - 0.001);
  const next = SIZES[Math.max(0, Math.min(SIZES.length - 1, (i < 0 ? 1 : i) + step))];
  // Keep the block being read in place while the text reflows.
  const anchor = active?.getBoundingClientRect().top;
  root.style.setProperty('--fm-scale', String(next));
  try {
    localStorage.setItem(SIZE_KEY, String(next));
  } catch {}
  if (active && anchor !== undefined) scrollBy({ top: active.getBoundingClientRect().top - anchor, behavior: 'instant' });
  paintBar();
};

const paintBar = () => {
  const btn = document.getElementById('focus-btn');
  btn?.setAttribute('aria-pressed', String(isOn()));
  const bar = document.getElementById('focus-bar');
  if (!bar) return;
  bar.hidden = !isOn();
  const s = size();
  bar.querySelector<HTMLButtonElement>('[data-fm="smaller"]')!.disabled = s <= SIZES[0];
  bar.querySelector<HTMLButtonElement>('[data-fm="bigger"]')!.disabled = s >= SIZES[SIZES.length - 1];
};

const set = (on: boolean) => {
  // Entering or leaving reflows the page. Keep the block being read at the same screen position.
  const anchorEl = active ?? blocks.find((b) => b.getBoundingClientRect().bottom > innerHeight * LINE) ?? null;
  const anchor = anchorEl?.getBoundingClientRect().top;
  if (on) root.dataset.focus = '1';
  else delete root.dataset.focus;
  try {
    on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY);
  } catch {}
  if (anchorEl && anchor !== undefined) scrollBy({ top: anchorEl.getBoundingClientRect().top - anchor, behavior: 'instant' });
  if (on) {
    setActive(anchorEl);
    pick();
  } else setActive(null);
  paintBar();
};

const move = (step: 1 | -1) => {
  if (!blocks.length) return;
  const i = active ? blocks.indexOf(active) : -1;
  const next = blocks[Math.max(0, Math.min(blocks.length - 1, i + step))];
  setActive(next);
  // Put the block top just above the reading line, so scroll-based picking agrees.
  scrollTo({ top: scrollY + next.getBoundingClientRect().top - innerHeight * (LINE - 0.05) });
};

// Bound once per session: these look the page up fresh, so they survive client-router swaps.
addEventListener('scroll', schedule, { passive: true });
addEventListener('resize', schedule, { passive: true });
addEventListener('keydown', (e) => {
  if (!hasLesson() || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target as HTMLElement;
  if (t?.matches?.('input, textarea, select, [contenteditable]') || t?.closest?.('dialog[open]')) return;
  if (e.key === 'f' || e.key === 'F') set(!isOn());
  else if (!isOn()) return;
  else if (e.key === 'Escape') set(false);
  else if (e.key === 'j') move(1);
  else if (e.key === 'k') move(-1);
  else if (e.key === '+' || e.key === '=') resize(1);
  else if (e.key === '-') resize(-1);
  else return;
  e.preventDefault();
});

export function initFocusMode() {
  const prose = document.querySelector<HTMLElement>('article .prose');
  const btn = document.getElementById('focus-btn');
  const bar = document.getElementById('focus-bar');
  blocks = [];
  active = null;
  if (!prose || !btn || !bar) return;
  // Headings light up with the block after them, so they are not stops of their own.
  // Widgets sit in display:contents <astro-island> wrappers; the island's first child is the visible box.
  blocks = [...prose.children]
    .map((c) => (c.tagName === 'ASTRO-ISLAND' ? c.firstElementChild : c))
    .filter((c): c is HTMLElement => c instanceof HTMLElement && !/^H[1-6]$/.test(c.tagName) && c.offsetHeight > 0);
  for (const b of blocks) b.classList.add('fm-block');
  if (once(prose)) {
    prose.addEventListener('click', (e) => {
      if (!isOn() || (e.target as HTMLElement).closest('a, button, input, select, textarea, summary')) return;
      const hit = blocks.find((b) => b.contains(e.target as Node));
      if (hit) setActive(hit);
    });
  }
  if (once(btn)) btn.addEventListener('click', () => set(!isOn()));
  if (once(bar)) {
    bar.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-fm]')?.dataset.fm;
      if (action === 'next') move(1);
      else if (action === 'prev') move(-1);
      else if (action === 'bigger') resize(1);
      else if (action === 'smaller') resize(-1);
      else if (action === 'exit') set(false);
    });
  }
  let saved = false;
  try {
    saved = localStorage.getItem(KEY) === '1';
  } catch {}
  // The head script already set data-focus; this syncs the button, bar and active block.
  if (saved) root.dataset.focus = '1';
  paintBar();
  pick();
}

onPage(initFocusMode);
