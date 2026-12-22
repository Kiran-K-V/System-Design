/**
 * One GPU that keeps the work of past requests in a radix tree, one memory cell per token, as SGLang's RadixAttention
 * does. A request walks down the tree, reuses the cells that match, computes the rest one token at a time, and then
 * writes its answer, which stays in the tree too.
 * Time is in milliseconds of screen time. The layout of the tree is here too, so a node test can check it.
 */

export const CAPACITY = 22;
export const ARRIVE_MS = 500;
export const MATCH_MS = 220;
export const SPLIT_MS = 800;
export const COMPUTE_MS = 600;
export const EVICT_MS = 1200;
/** Time for the tree to slide into a new shape. Shorter than every phase that changes the shape. */
export const MOVE_MS = 420;
export const QUEUE_MAX = 2;
const GAP_MS = 400;

export const SYSTEM = ['You', 'are', 'a', 'guide'];
export const ROME = ['3', 'days', 'in', 'Rome'];
export const OSLO = ['3', 'days', 'in', 'Oslo'];
export const HOTEL = ['Find', 'a', 'cheap', 'hotel'];
export const TRAIN = ['Book', 'a', 'night', 'train'];
export const BALI = ['Go', 'to', 'Bali', 'in', 'May'];
const QUESTIONS = [OSLO, TRAIN, BALI, ROME, HOTEL];
export const FOLLOW_UPS = [['Add', 'food'], ['Cheaper']];
/** Every answer is one token, so the picture stays small. */
export const ANSWER = 'OK';

export interface Cell {
  id: number;
  word: string;
}

export interface TreeNode {
  id: number;
  /** 0 is the root, which holds no tokens. */
  parent: number;
  /** Place among the children of the parent. */
  order: number;
  cells: Cell[];
  /** Number of the last request that used the whole node. Smaller is older. */
  used: number;
}

export type Mark = 'reused' | 'computed' | 'answer';

export interface Request {
  id: number;
  /** The prompt, then the answer. */
  words: string[];
  /** Number of tokens in the prompt. */
  prompt: number;
}

export type Phase =
  | { kind: 'arrive' }
  | { kind: 'match'; node: number; offset: number }
  | { kind: 'split'; node: number; head: number }
  | { kind: 'evict'; node: number }
  /** `cell` is null when nothing is kept. `stored` cells were already in the tree (the end of an exact repeat). */
  | { kind: 'compute'; cell: number | null; stored: boolean; node: number; offset: number };

/** A request with one mark and one tree cell for each token that is done. A cell is null when nothing is kept. */
export interface Progress {
  request: Request;
  marks: Mark[];
  cells: (number | null)[];
}

export interface Running extends Progress {
  /** Position in the tree: a node and the number of its cells walked. */
  node: number;
  offset: number;
  /** The leaf that this request grows. */
  own: number;
  /** Cells that this request added to the tree. */
  added: number;
  phase: Phase;
  from: number;
  at: number;
}

export interface World {
  t: number;
  capacity: number;
  /** False: the server forgets each request at once. */
  keep: boolean;
  tree: TreeNode[];
  /** The tree before its last change, for the slide between the two shapes. */
  before: TreeNode[];
  changedAt: number;
  run: Running | null;
  queue: Request[];
  nextStart: number;
  /** The last two finished requests, newest last. */
  history: Progress[];
  finished: number;
  /** Words of the last leaf that was removed. */
  removed: string[];
  /** The conversation that a next turn continues. `prompt` is its last prompt, without the answer. */
  chat: { question: string[]; prompt: string[]; turns: number } | null;
  asked: number;
  stamps: number;
  nextId: number;
}

export type Action =
  /** Starts a chat. Without a question, the next one from the list. */
  | { type: 'ask'; question?: string[] }
  /** Continues the chat, or starts a new one when the chat is over. */
  | { type: 'turn' }
  /** Repeats the question of the chat with the clock time added. */
  | { type: 'stamp'; place: 'first' | 'last' };

export const usedCells = (tree: TreeNode[]) => tree.reduce((n, x) => n + x.cells.length, 0);
export const childrenOf = (tree: TreeNode[], id: number) => tree.filter((x) => x.parent === id).sort((a, b) => a.order - b.order);
const byId = (tree: TreeNode[], id: number) => tree.find((x) => x.id === id);

export function pathTo(tree: TreeNode[], id: number): TreeNode[] {
  const path: TreeNode[] = [];
  for (let n = byId(tree, id); n; n = byId(tree, n.parent)) path.unshift(n);
  return path;
}

/** The leaf that goes next: the least recently used one that the running request does not need. */
export function victim(w: World): TreeNode | undefined {
  const locked = new Set(w.run ? pathTo(w.tree, w.run.node) : []);
  const parents = new Set(w.tree.map((n) => n.parent));
  return w.tree.filter((n) => !parents.has(n.id) && !locked.has(n)).sort((a, b) => a.used - b.used || a.id - b.id)[0];
}

function change(w: World) {
  if (w.changedAt !== w.t) w.before = structuredClone(w.tree);
  w.changedAt = w.t;
}

function enter(w: World, r: Running, phase: Phase, ms: number) {
  r.phase = phase;
  r.from = w.t;
  r.at = w.t + ms;
}

function touch(w: World, id: number, used: number) {
  for (const n of pathTo(w.tree, id)) n.used = used;
}

/** Cuts a node after `k` cells. The new node is the shared head. The old id stays on the tail. */
function split(w: World, n: TreeNode, k: number): TreeNode {
  change(w);
  const head: TreeNode = { id: w.nextId++, parent: n.parent, order: n.order, cells: n.cells.slice(0, k), used: n.used };
  n.cells = n.cells.slice(k);
  n.parent = head.id;
  n.order = 0;
  w.tree.push(head);
  return head;
}

/** Decides what the GPU does next for the running request. */
function plan(w: World) {
  const r = w.run!;
  const { words, prompt, id } = r.request;
  const done = r.marks.length;
  if (done === words.length) return finish(w);
  const word = words[done];
  const node = byId(w.tree, r.node);

  if (!w.keep) return enter(w, r, { kind: 'compute', cell: null, stored: false, node: 0, offset: 0 }, COMPUTE_MS);

  const inside = !!node && r.offset < node.cells.length;
  const next = inside ? node : childrenOf(w.tree, r.node).find((c) => c.cells[0].word === word);
  const offset = inside ? r.offset : 0;
  if (next && next.cells[offset].word === word) {
    // The answer starts from the output of the last prompt token, so the GPU always computes that token.
    if (done < prompt - 1) return enter(w, r, { kind: 'match', node: next.id, offset }, MATCH_MS);
    return enter(w, r, { kind: 'compute', cell: next.cells[offset].id, stored: true, node: next.id, offset }, COMPUTE_MS);
  }

  if (inside && r.offset > 0) {
    const head = split(w, node, r.offset);
    r.node = head.id;
    return enter(w, r, { kind: 'split', node: node.id, head: head.id }, SPLIT_MS);
  }

  // Every request is shorter than the memory, so there is always another leaf to remove.
  if (usedCells(w.tree) >= w.capacity) return enter(w, r, { kind: 'evict', node: victim(w)!.id }, EVICT_MS);

  change(w);
  const cell = { id: w.nextId++, word };
  r.added++;
  if (node && r.node === r.own && !w.tree.some((x) => x.parent === node.id)) {
    node.cells.push(cell);
  } else {
    const order = Math.max(-1, ...childrenOf(w.tree, r.node).map((c) => c.order)) + 1;
    const leaf: TreeNode = { id: w.nextId++, parent: r.node, order, cells: [cell], used: id };
    w.tree.push(leaf);
    r.node = r.own = leaf.id;
  }
  r.offset = byId(w.tree, r.node)!.cells.length;
  touch(w, r.node, id);
  enter(w, r, { kind: 'compute', cell: cell.id, stored: false, node: r.node, offset: r.offset - 1 }, COMPUTE_MS);
}

function walk(w: World, r: Running, id: number, offset: number) {
  const node = byId(w.tree, id)!;
  r.node = id;
  r.offset = offset + 1;
  // A node that the walk leaves half way will be cut, and its tail was not used.
  if (r.offset === node.cells.length) touch(w, id, r.request.id);
  return node.cells[offset].id;
}

function step(w: World) {
  const r = w.run!;
  const p = r.phase;
  if (p.kind === 'match') {
    r.cells.push(walk(w, r, p.node, p.offset));
    r.marks.push('reused');
  } else if (p.kind === 'compute') {
    if (p.stored) walk(w, r, p.node, p.offset);
    r.cells.push(p.cell);
    r.marks.push(r.marks.length < r.request.prompt ? 'computed' : 'answer');
  } else if (p.kind === 'evict') {
    change(w);
    const out = byId(w.tree, p.node)!;
    w.removed = out.cells.map((c) => c.word);
    w.tree = w.tree.filter((n) => n !== out);
  }
  plan(w);
}

function finish(w: World) {
  const { request, marks, cells } = w.run!;
  w.history = [...w.history, { request, marks, cells }].slice(-2);
  w.finished++;
  w.run = null;
  w.nextStart = w.t + GAP_MS;
}

function start(w: World) {
  const request = w.queue.shift()!;
  w.run = { request, marks: [], cells: [], node: 0, offset: 0, own: -1, added: 0, phase: { kind: 'arrive' }, from: w.t, at: w.t + ARRIVE_MS };
}

export function nextEventAt(w: World): number {
  if (w.run) return w.run.at;
  return w.queue.length ? Math.max(w.t, w.nextStart) : Infinity;
}

export function run(from: World, until: number, stop?: (w: World) => boolean): World {
  const w = structuredClone(from);
  for (;;) {
    const at = nextEventAt(w);
    if (at > until || at === Infinity) break;
    w.t = at;
    if (w.run) step(w);
    else start(w);
    if (stop?.(w)) return w;
  }
  if (Number.isFinite(until)) w.t = until;
  return w;
}

export const chatOver = (w: World) => !w.chat || w.chat.turns >= FOLLOW_UPS.length;

export function act(from: World, a: Action): World {
  if (from.queue.length >= QUEUE_MAX) return from;
  const w = structuredClone(from);
  let prompt: string[];
  if (a.type === 'stamp') {
    const question = w.chat?.question ?? QUESTIONS[0];
    const time = `09:${41 + (w.stamps++ % 19)}`;
    prompt = a.place === 'first' ? [time, ...SYSTEM, ...question] : [...SYSTEM, ...question, time];
  } else if (a.type === 'turn' && w.chat && !chatOver(w)) {
    prompt = [...w.chat.prompt, ANSWER, ...FOLLOW_UPS[w.chat.turns]];
    w.chat = { ...w.chat, prompt, turns: w.chat.turns + 1 };
  } else {
    const question = (a.type === 'ask' && a.question) || QUESTIONS[w.asked++ % QUESTIONS.length];
    prompt = [...SYSTEM, ...question];
    w.chat = { question, prompt, turns: 0 };
  }
  w.queue.push({ id: w.nextId++, words: [...prompt, ANSWER], prompt: prompt.length });
  if (!w.run && w.t >= w.nextStart) start(w);
  return w;
}

export function emptyWorld(keep = true): World {
  return { t: 0, capacity: CAPACITY, keep, tree: [], before: [], changedAt: -MOVE_MS, run: null, queue: [], nextStart: 0, history: [], finished: 0, removed: [], chat: null, asked: 0, stamps: 0, nextId: 1 };
}

/* ---------- Layout ---------- */

export const CELL_H = 32;
export const BOX_H = CELL_H + 4;
export const cellWidth = (word: string) => Math.max(28, Math.round(word.length * 7.8) + 14);

export interface Spot {
  x: number;
  y: number;
  w: number;
}
/** One hand-drawn box around a node. `y` is the center of its first line. */
export interface Box extends Spot {
  node: number;
  first: number;
  h: number;
}
export interface Layout {
  root: { x: number; y: number };
  cells: Map<number, Spot & { node: number }>;
  boxes: Box[];
  /** From a cell of the parent (null is the root) to the first cell of the child. `inline`: the child is to the right, not below. */
  links: { from: number | null; to: number; inline: boolean }[];
  /** Where a tag such as "oldest" goes, per leaf. */
  tags: Map<number, { x: number; y: number }>;
}

export interface Geometry {
  narrow: boolean;
  width: number;
  /** Left edge of the first cell. */
  left: number;
  /** The area that the tree may fill. The tree stays in its middle. */
  top: number;
  height: number;
}
export const WIDE: Geometry = { narrow: false, width: 720, left: 32, top: 80, height: 224 };
export const NARROW: Geometry = { narrow: true, width: 380, left: 28, top: 112, height: 288 };
const NODE_GAP = 18;
const INLINE_GAP = 14;
const INDENT = 20;
/** Room for the tag next to a leaf. */
export const TAG_W = 58;
const TAG_H = 20;
/** Space that a node needs to sit on the row of its parent: the width of the longest chat message. It is fixed, so a node that grows never changes row. */
const INLINE_W = 112;
/** Distance between two lines of one node that wraps. */
const LINE = 31;

const wordsWidth = (n: TreeNode) => n.cells.reduce((sum, c) => sum + cellWidth(c.word), 0);
const mean = (a: number, b: number) => (a + b) / 2;

export function layout(tree: TreeNode[], g: Geometry): Layout {
  return g.narrow ? indented(tree, g) : sideways(tree, g);
}

/** The tree grows to the right. A parent sits in the middle of its children. */
function sideways(tree: TreeNode[], g: Geometry): Layout {
  const out: Layout = { root: { x: 14, y: g.top + g.height / 2 }, cells: new Map(), boxes: [], links: [], tags: new Map() };
  const parents = new Set(tree.map((n) => n.parent));
  const leaves = tree.filter((n) => !parents.has(n.id)).length;
  const pitch = Math.min(64, g.height / leaves);
  let y = g.top + g.height / 2 - (pitch * (leaves - 1)) / 2;
  const place = (n: TreeNode, x: number): number => {
    const width = wordsWidth(n);
    const kids = childrenOf(tree, n.id);
    let mid = y;
    if (kids.length) {
      const ys = kids.map((k) => place(k, x + width + NODE_GAP));
      mid = mean(ys[0], ys[ys.length - 1]);
      for (const k of kids) out.links.push({ from: n.cells[n.cells.length - 1].id, to: k.cells[0].id, inline: true });
    } else {
      out.tags.set(n.id, { x: x + width + 9, y });
      y += pitch;
    }
    let cx = x;
    for (const c of n.cells) {
      out.cells.set(c.id, { x: cx, y: mid, w: cellWidth(c.word), node: n.id });
      cx += cellWidth(c.word);
    }
    out.boxes.push({ node: n.id, first: n.cells[0].id, x, y: mid, w: width, h: BOX_H });
    return mid;
  };
  const top = childrenOf(tree, 0);
  const ys = top.map((n) => place(n, g.left));
  for (const n of top) out.links.push({ from: null, to: n.cells[0].id, inline: true });
  if (ys.length) out.root.y = mean(ys[0], ys[ys.length - 1]);
  return out;
}

/** One node below the other, indented under its parent. A long node wraps. An only child stays on the row of its parent if it fits. */
function indented(tree: TreeNode[], g: Geometry): Layout {
  const out: Layout = { root: { x: 10, y: g.top + g.height / 2 }, cells: new Map(), boxes: [], links: [], tags: new Map() };
  const items: { n: TreeNode; x: number; h: number; below: number; spots: (Spot & { id: number })[]; w: number; tagX: number; inline: boolean }[] = [];
  const visit = (n: TreeNode, x: number, inline: boolean) => {
    let cx = x;
    let line = 0;
    let right = x;
    const spots = n.cells.map((c) => {
      const w = cellWidth(c.word);
      if (cx + w > g.width - 6 && cx > x) {
        line++;
        cx = x;
      }
      const spot = { id: c.id, x: cx, y: line * LINE, w };
      cx += w;
      right = Math.max(right, cx);
      return spot;
    });
    const kids = childrenOf(tree, n.id);
    // A tag sits after the last word. Without room there, it gets a line of its own.
    const beside = (line ? cx : right) + TAG_W <= g.width;
    items.push({ n, x, h: BOX_H + line * LINE, below: kids.length || beside ? 0 : TAG_H, spots, w: right - x, tagX: beside ? cx + 8 : x + 4, inline });
    const joins = kids.length === 1 && n.parent !== 0 && !line && right + INLINE_GAP + Math.max(INLINE_W, wordsWidth(kids[0])) + TAG_W <= g.width;
    for (const k of kids) visit(k, joins ? right + INLINE_GAP : x + INDENT, joins);
  };
  for (const n of childrenOf(tree, 0)) visit(n, g.left, false);

  const rows = items.filter((i) => !i.inline);
  const used = rows.reduce((sum, i) => sum + i.h + i.below, 0);
  const gap = Math.max(4, Math.min(16, (g.height - used) / Math.max(1, rows.length - 1)));
  let y = g.top + Math.max(0, (g.height - used - gap * (rows.length - 1)) / 2) + BOX_H / 2;
  if (items.length) out.root.y = y;
  let above = 0;
  for (const { n, x, h, below, spots, w, tagX, inline } of items) {
    if (!inline) {
      y += above;
      above = h + below + gap;
    }
    for (const s of spots) out.cells.set(s.id, { x: s.x, y: y + s.y, w: s.w, node: n.id });
    out.boxes.push({ node: n.id, first: n.cells[0].id, x, y, w, h });
    const parent = byId(tree, n.parent)?.cells;
    out.links.push({ from: parent ? parent[inline ? parent.length - 1 : 0].id : null, to: n.cells[0].id, inline });
    if (!tree.some((k) => k.parent === n.id)) out.tags.set(n.id, { x: tagX, y: y + h - BOX_H + (below ? BOX_H / 2 + TAG_H / 2 : 0) });
  }
  return out;
}
