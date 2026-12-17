/**
 * Focus mode: dim every lesson block except the one being read.
 * The reader sets the pace: scroll, click a block, or press j / k. `f` toggles, Escape exits.
 * The active block is the one under a reading line at 40% of the viewport height.
 */
import { onPage, once } from './page';

const KEY = 'sd-focus';
const LINE = 0.4;
const root = document.documentElement;

let blocks: HTMLElement[] = [];
let active: HTMLElement | null = null;
let frame = 0;

/** The element before a block in the prose flow, looking past an island wrapper. */
const lead = (el: Element) => (el.parentElement?.tagName === 'ASTRO-ISLAND' ? el.parentElement : el).previousElementSibling;

const isOn = () => root.classList.contains('focus-on');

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

const paintButton = () => {
  const btn = document.getElementById('focus-btn');
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(isOn()));
  const hint = document.getElementById('focus-hint');
  if (hint) hint.hidden = !isOn();
};

const set = (on: boolean) => {
  root.classList.toggle('focus-on', on);
  try {
    on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY);
  } catch {}
  if (on) pick();
  else setActive(null);
  paintButton();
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
  if (!document.getElementById('focus-btn')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target as HTMLElement;
  if (t?.matches?.('input, textarea, select, [contenteditable]') || t?.closest?.('dialog[open]')) return;
  if (e.key === 'f') set(!isOn());
  else if (!isOn()) return;
  else if (e.key === 'Escape') set(false);
  else if (e.key === 'j') move(1);
  else if (e.key === 'k') move(-1);
  else return;
  e.preventDefault();
});

export function initFocusMode() {
  const prose = document.querySelector<HTMLElement>('article .prose');
  const btn = document.getElementById('focus-btn');
  if (!prose || !btn) {
    blocks = [];
    setActive(null);
    root.classList.remove('focus-on');
    return;
  }
  // Headings light up with the block after them, so they are not stops of their own.
  // Widgets sit in display:contents <astro-island> wrappers; the island's first child is the visible box.
  blocks = [...prose.children]
    .map((c) => (c.tagName === 'ASTRO-ISLAND' ? c.firstElementChild : c))
    .filter((c): c is HTMLElement => c instanceof HTMLElement && !/^H[1-6]$/.test(c.tagName) && c.offsetHeight > 0);
  for (const b of blocks) b.classList.add('fm-block');
  active = null;
  if (once(prose)) {
    prose.addEventListener('click', (e) => {
      if (!isOn() || (e.target as HTMLElement).closest('a, button, input, select, textarea, summary')) return;
      const hit = blocks.find((b) => b.contains(e.target as Node));
      if (hit) setActive(hit);
    });
  }
  if (once(btn)) btn.addEventListener('click', () => set(!isOn()));
  let saved = false;
  try {
    saved = localStorage.getItem(KEY) === '1';
  } catch {}
  set(saved);
}

onPage(initFocusMode);
