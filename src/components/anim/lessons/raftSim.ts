import { majority } from './quorum.ts';

/**
 * A small deterministic Raft cluster: elections, log replication and the commit rule from the paper.
 * Left out: snapshots, membership changes, pre-vote. Time is in milliseconds.
 * Every function returns a new state, so any moment can be kept and replayed.
 */

export const SERVERS = 5;
export const QUORUM = majority(SERVERS);
/** The paper's example range for election timeouts. */
export const ELECTION_MS = [150, 300] as const;
const HEARTBEAT_MS = 50;
const DELAY_MS = [12, 20] as const;
const KEPT_NOTES = 5;

export type Role = 'follower' | 'candidate' | 'leader';
export type Tone = 'ok' | 'warn' | 'bad' | 'muted';

export interface Entry {
  term: number;
  value: string;
}

export interface Server {
  id: number;
  up: boolean;
  /** Servers can talk only when they are on the same side of the cut. */
  cutOff: boolean;
  role: Role;
  term: number;
  votedFor: number | null;
  log: Entry[];
  /** Number of entries this server knows are committed. Forgotten in a crash, as in the paper. */
  commit: number;
  votes: number[];
  next: number[];
  match: number[];
  timerFrom: number;
  /** Next election timeout, or next heartbeat for a leader. */
  timerAt: number;
}

export type Body =
  | { kind: 'ask-vote'; lastTerm: number; lastIndex: number }
  | { kind: 'vote'; granted: boolean }
  | { kind: 'append'; prevIndex: number; prevTerm: number; entries: Entry[]; commit: number }
  | { kind: 'ack'; ok: boolean; index: number };

export interface Message {
  id: number;
  from: number;
  to: number;
  term: number;
  sentAt: number;
  arriveAt: number;
  lost: boolean;
  body: Body;
}

export interface Note {
  id: number;
  text: string;
  tone: Tone;
}

export interface Cluster {
  t: number;
  rng: number;
  nextId: number;
  writes: number;
  servers: Server[];
  messages: Message[];
  notes: Note[];
}

export type Action =
  | { type: 'crash' | 'restart' | 'cut' | 'rejoin'; id: number }
  | { type: 'write'; id: number }
  | { type: 'heal' };

export const nameOf = (id: number) => `S${id + 1}`;

/** Mulberry32, with its state kept in the cluster. */
function random(c: Cluster): number {
  c.rng = (c.rng + 0x6d2b79f5) | 0;
  let x = Math.imul(c.rng ^ (c.rng >>> 15), 1 | c.rng);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
const between = (c: Cluster, [lo, hi]: readonly [number, number]) => lo + random(c) * (hi - lo);

function note(c: Cluster, tone: Tone, text: string) {
  c.notes = [...c.notes, { id: c.nextId++, text, tone }].slice(-KEPT_NOTES);
}

function setTimer(c: Cluster, s: Server, ms: number) {
  s.timerFrom = c.t;
  s.timerAt = c.t + ms;
}
const resetElection = (c: Cluster, s: Server) => setTimer(c, s, between(c, ELECTION_MS));

function send(c: Cluster, from: Server, to: number, body: Body) {
  c.messages.push({
    id: c.nextId++,
    from: from.id,
    to,
    term: from.term,
    sentAt: c.t,
    arriveAt: c.t + between(c, DELAY_MS),
    lost: from.cutOff !== c.servers[to].cutOff,
    body,
  });
}

const peers = (s: Server) => Array.from({ length: SERVERS }, (_, i) => i).filter((i) => i !== s.id);
const lastTerm = (s: Server) => s.log.at(-1)?.term ?? 0;

function sendAppend(c: Cluster, s: Server, to: number) {
  const prevIndex = s.next[to];
  send(c, s, to, { kind: 'append', prevIndex, prevTerm: s.log[prevIndex - 1]?.term ?? 0, entries: s.log.slice(prevIndex), commit: s.commit });
}

function heartbeat(c: Cluster, s: Server) {
  for (const p of peers(s)) sendAppend(c, s, p);
  setTimer(c, s, HEARTBEAT_MS);
}

function startElection(c: Cluster, s: Server) {
  const again = s.role === 'candidate';
  s.role = 'candidate';
  s.term += 1;
  s.votedFor = s.id;
  s.votes = [s.id];
  resetElection(c, s);
  note(c, 'warn', again ? `${nameOf(s.id)} got no majority. It tries again in term ${s.term}.` : `${nameOf(s.id)} heard no leader. It asks for votes in term ${s.term}.`);
  for (const p of peers(s)) send(c, s, p, { kind: 'ask-vote', lastTerm: lastTerm(s), lastIndex: s.log.length });
}

function becomeLeader(c: Cluster, s: Server) {
  s.role = 'leader';
  s.next = Array(SERVERS).fill(s.log.length);
  s.match = Array(SERVERS).fill(0);
  note(c, 'ok', `${nameOf(s.id)} has ${s.votes.length} of ${SERVERS} votes. It leads term ${s.term}.`);
  if (s.log.length > s.commit && lastTerm(s) < s.term) {
    note(c, 'muted', `${nameOf(s.id)} holds older entries it cannot commit yet. Its next write commits them too.`);
  }
  heartbeat(c, s);
}

function adoptTerm(c: Cluster, s: Server, term: number) {
  if (s.role === 'leader') {
    note(c, 'warn', `${nameOf(s.id)} sees term ${term}, newer than its own ${s.term}. It steps down.`);
    resetElection(c, s);
  }
  s.role = 'follower';
  s.term = term;
  s.votedFor = null;
  s.votes = [];
}

function advanceCommit(c: Cluster, s: Server) {
  for (let n = s.log.length; n > s.commit; n--) {
    const copies = 1 + peers(s).filter((p) => s.match[p] >= n).length;
    // Counting copies is only safe for an entry of the leader's own term (Figure 8 in the paper).
    if (s.log[n - 1].term !== s.term || copies < QUORUM) continue;
    const values = s.log.slice(s.commit, n).map((e) => e.value).join(', ');
    s.commit = n;
    note(c, 'ok', `${values} committed: ${copies} of ${SERVERS} servers have a copy. The client gets an OK.`);
    return;
  }
}

function onAppend(c: Cluster, s: Server, m: Message, b: Extract<Body, { kind: 'append' }>) {
  if (m.term < s.term) return send(c, s, m.from, { kind: 'ack', ok: false, index: 0 });
  s.role = 'follower';
  s.votes = [];
  resetElection(c, s);
  const fits = b.prevIndex === 0 || s.log[b.prevIndex - 1]?.term === b.prevTerm;
  if (!fits) return send(c, s, m.from, { kind: 'ack', ok: false, index: Math.min(s.log.length, b.prevIndex - 1) });

  const conflict = b.entries.findIndex((e, k) => s.log[b.prevIndex + k] && s.log[b.prevIndex + k].term !== e.term);
  if (conflict >= 0) {
    const dropped = s.log.splice(b.prevIndex + conflict);
    note(c, 'bad', `${nameOf(s.id)} drops ${dropped.map((e) => e.value).join(', ')}. The leader's log wins.`);
  }
  const end = b.prevIndex + b.entries.length;
  if (end > s.log.length) s.log.push(...b.entries.slice(s.log.length - b.prevIndex));
  s.commit = Math.max(s.commit, Math.min(b.commit, end));
  send(c, s, m.from, { kind: 'ack', ok: true, index: end });
}

function receive(c: Cluster, m: Message) {
  const s = c.servers[m.to];
  if (m.lost || !s.up) return;
  if (m.term > s.term) adoptTerm(c, s, m.term);
  const b = m.body;
  switch (b.kind) {
    case 'ask-vote': {
      const upToDate = b.lastTerm > lastTerm(s) || (b.lastTerm === lastTerm(s) && b.lastIndex >= s.log.length);
      const granted = m.term === s.term && upToDate && (s.votedFor === null || s.votedFor === m.from);
      if (granted) {
        s.votedFor = m.from;
        resetElection(c, s);
      } else if (m.term === s.term && !upToDate) {
        note(c, 'bad', `${nameOf(s.id)} refuses ${nameOf(m.from)}: the log of ${nameOf(m.from)} is behind.`);
      }
      return send(c, s, m.from, { kind: 'vote', granted });
    }
    case 'vote':
      if (s.role !== 'candidate' || m.term !== s.term || !b.granted || s.votes.includes(m.from)) return;
      s.votes.push(m.from);
      if (s.votes.length >= QUORUM) becomeLeader(c, s);
      return;
    case 'append':
      return onAppend(c, s, m, b);
    case 'ack':
      if (s.role !== 'leader' || m.term !== s.term) return;
      if (b.ok) {
        s.match[m.from] = Math.max(s.match[m.from], b.index);
        s.next[m.from] = Math.max(s.next[m.from], b.index);
        advanceCommit(c, s);
      } else {
        s.next[m.from] = Math.max(s.match[m.from], b.index);
        sendAppend(c, s, m.from);
      }
  }
}

export function nextEventAt(c: Cluster): number {
  return Math.min(Infinity, ...c.messages.map((m) => m.arriveAt), ...c.servers.filter((s) => s.up).map((s) => s.timerAt));
}

/** Runs until time `until`, or until the first event after which `stop` is true. */
export function run(from: Cluster, until: number, stop?: (c: Cluster) => boolean): Cluster {
  const c = structuredClone(from);
  for (let at = nextEventAt(c); at <= until; at = nextEventAt(c)) {
    c.t = at;
    const m = c.messages.find((x) => x.arriveAt === at);
    if (m) {
      c.messages = c.messages.filter((x) => x !== m);
      receive(c, m);
    } else {
      const s = c.servers.find((x) => x.up && x.timerAt === at)!;
      if (s.role === 'leader') heartbeat(c, s);
      else startElection(c, s);
    }
    if (stop?.(c)) return c;
  }
  c.t = until;
  return c;
}

export function act(from: Cluster, a: Action): Cluster {
  const c = structuredClone(from);
  const loseCrossing = () => {
    for (const m of c.messages) if (c.servers[m.from].cutOff !== c.servers[m.to].cutOff) m.lost = true;
  };
  if (a.type === 'heal') {
    for (const s of c.servers) s.cutOff = false;
    note(c, 'ok', 'The network is whole again.');
    return c;
  }
  const s = c.servers[a.id];
  switch (a.type) {
    case 'crash':
      s.up = false;
      note(c, 'bad', `${nameOf(s.id)} crashed.`);
      break;
    case 'restart':
      // Term, vote and log are on disk. Everything else is lost.
      Object.assign(s, { up: true, role: 'follower', votes: [], commit: 0 });
      resetElection(c, s);
      note(c, 'muted', `${nameOf(s.id)} is back. It kept its term and log on disk.`);
      break;
    case 'cut':
      s.cutOff = true;
      loseCrossing();
      note(c, 'bad', `${nameOf(s.id)} is cut off from the main group.`);
      break;
    case 'rejoin':
      s.cutOff = false;
      loseCrossing();
      note(c, 'ok', `${nameOf(s.id)} can reach the main group again.`);
      break;
    case 'write': {
      if (!s.up || s.role !== 'leader') break;
      const value = String.fromCharCode(65 + (c.writes++ % 26));
      s.log.push({ term: s.term, value });
      note(c, 'warn', `A client writes ${value} to ${nameOf(s.id)}. One copy so far.`);
      heartbeat(c, s);
    }
  }
  return c;
}

export function newCluster(seed: number): Cluster {
  const c: Cluster = { t: 0, rng: seed, nextId: 0, writes: 0, servers: [], messages: [], notes: [] };
  for (let id = 0; id < SERVERS; id++) {
    const s: Server = { id, up: true, cutOff: false, role: 'follower', term: 1, votedFor: null, log: [], commit: 0, votes: [], next: [], match: [], timerFrom: 0, timerAt: 0 };
    resetElection(c, s);
    c.servers.push(s);
  }
  return c;
}

export const leaders = (c: Cluster) => c.servers.filter((s) => s.up && s.role === 'leader').sort((a, b) => b.term - a.term);

/** True when every live server follows one leader and agrees on the whole log. */
export function calm(c: Cluster): boolean {
  const lead = leaders(c);
  if (lead.length !== 1) return false;
  const [l] = lead;
  const key = JSON.stringify(l.log);
  return c.servers.every((s) => !s.up || (s.term === l.term && s.commit === l.log.length && JSON.stringify(s.log) === key && (s === l || l.next[s.id] === l.log.length)));
}
