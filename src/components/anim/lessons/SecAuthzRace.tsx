import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

interface Step {
  caption: string;
  storeSub: string;
  cacheSub: string;
  storeNote?: [string, Tone];
  cacheNote?: [string, Tone];
  docsNote?: [string, Tone];
  bobNote?: [string, Tone];
  tones?: Partial<Record<'alice' | 'store' | 'cache' | 'bob' | 'docs', Tone>>;
  copyTone?: Tone;
  packets: FlowPacket[];
  active: string[];
}

const steps: Step[] = [
  {
    caption:
      'Bob is an editor of folder Q3. The permission store holds the truth. The docs service asks a cache, a nearby copy of the permissions, so it does not call the store on every request. Both hold the same permission list. Think of a counter that goes up on every permission change. Both are at change 5.',
    storeSub: 'latest: change 5',
    cacheSub: 'has: change 5',
    storeNote: ['Bob: editor of Q3', 'muted'],
    cacheNote: ['Bob: editor of Q3', 'muted'],
    packets: [],
    active: [],
  },
  {
    caption:
      'Alice removes Bob from the folder. The store records it as change 6. The cache copy updates a little later, because copying takes time. For a short while the two disagree. That gap is normal and often unavoidable.',
    storeSub: 'latest: change 6',
    cacheSub: 'has: change 5',
    storeNote: ['Bob removed', 'ok'],
    cacheNote: ['Bob: still editor', 'warn'],
    copyTone: 'warn',
    packets: [{ from: 'alice', to: 'store', label: 'remove Bob' }],
    active: ['store'],
  },
  {
    caption:
      'Before the copy arrives, a colleague saves a new document, 1043, into folder Q3. The folder’s permissions now apply to a file that did not exist when Bob was removed. Nothing has gone wrong yet.',
    storeSub: 'latest: change 6',
    cacheSub: 'has: change 5',
    storeNote: ['Bob removed', 'ok'],
    cacheNote: ['Bob: still editor', 'warn'],
    docsNote: ['1043 saved in Q3', 'muted'],
    copyTone: 'warn',
    packets: [],
    active: ['docs'],
  },
  {
    caption:
      'Bob opens document 1043. The docs service asks the cache. The cache still shows change 5, so it says Bob is an editor. The service lets him in. Bob was removed, yet he reads new content. Google’s Zanzibar paper calls this the new enemy problem.',
    storeSub: 'latest: change 6',
    cacheSub: 'has: change 5',
    storeNote: ['Bob removed', 'ok'],
    cacheNote: ['answers: allow', 'bad'],
    docsNote: ['let Bob in', 'bad'],
    bobNote: ['reads 1043', 'bad'],
    tones: { bob: 'bad', cache: 'bad' },
    copyTone: 'warn',
    packets: [
      { from: 'bob', to: 'docs', label: 'open 1043' },
      { from: 'docs', to: 'cache', label: 'may Bob?', delay: 0.9 },
    ],
    active: [],
  },
  {
    caption:
      'The fix starts when the file is saved. The permission system hands back a token, a small opaque value that means “at least as fresh as change 6”. The docs service stores the token next to document 1043.',
    storeSub: 'latest: change 6',
    cacheSub: 'has: change 5',
    storeNote: ['Bob removed', 'ok'],
    cacheNote: ['Bob: still editor', 'warn'],
    docsNote: ['1043 + token: change 6', 'ok'],
    copyTone: 'warn',
    packets: [{ from: 'store', to: 'docs', label: 'token: 6', tone: 'ok' }],
    active: ['docs'],
  },
  {
    caption:
      'Bob tries again. The check carries the token. The cache sees that it holds change 5, which is older than 6, so it must not answer. The service asks the store instead. The store knows Bob was removed, so the answer is no. Old documents still use the cache and stay fast.',
    storeSub: 'latest: change 6',
    cacheSub: 'has: change 5',
    storeNote: ['answers: deny', 'ok'],
    cacheNote: ['too old for token 6', 'warn'],
    docsNote: ['asked the store', 'ok'],
    bobNote: ['denied', 'ok'],
    tones: { bob: 'ok' },
    copyTone: 'warn',
    packets: [
      { from: 'bob', to: 'docs', label: 'open 1043' },
      { from: 'docs', to: 'cache', label: 'token 6?', delay: 0.9 },
      { from: 'docs', to: 'store', label: 'ask', delay: 1.8, tone: 'ok' },
    ],
    active: ['store'],
  },
];

export default function SecAuthzRace() {
  return (
    <AnimFrame title="Revoke race and the consistency token" steps={steps} interval={5200}>
      {(i, s) => {
        const t = s.tones ?? {};
        const nodes: FlowNode[] = [
          { id: 'alice', x: 90, y: 70, w: 130, h: 56, label: 'Alice', sub: 'folder owner', tone: t.alice },
          { id: 'store', x: 360, y: 70, w: 180, h: 64, label: 'Permission store', sub: s.storeSub, shape: 'db', tone: t.store },
          { id: 'cache', x: 630, y: 70, w: 160, h: 64, label: 'Cache copy', sub: s.cacheSub, tone: t.cache },
          { id: 'bob', x: 90, y: 270, w: 130, h: 56, label: 'Bob', sub: 'removed user', tone: t.bob },
          { id: 'docs', x: 360, y: 270, w: 180, h: 64, label: 'Docs service', sub: 'folder Q3', tone: t.docs },
        ];
        const edges: FlowEdge[] = [
          { from: 'alice', to: 'store', label: 'update', labelAt: [0, -18] },
          { from: 'store', to: 'cache', label: 'slow copy', dashed: true, tone: s.copyTone, labelAt: [0, -18] },
          { from: 'bob', to: 'docs', label: 'open file', labelAt: [0, -18] },
          { from: 'docs', to: 'cache', label: 'may Bob?', labelAt: [62, 6] },
          { from: 'docs', to: 'store', label: 'ask', dashed: true, labelAt: [-30, 0] },
        ];
        const noteAt = (id: 'store' | 'cache' | 'docs' | 'bob', n?: [string, Tone]): FlowNote[] => {
          if (!n) return [];
          const pos = { store: [360, 20], cache: [630, 20], docs: [360, 322], bob: [90, 322] }[id];
          return [{ x: pos[0], y: pos[1], text: n[0], anchor: 'middle', size: 14, tone: n[1] }];
        };
        const notes = [...noteAt('store', s.storeNote), ...noteAt('cache', s.cacheNote), ...noteAt('docs', s.docsNote), ...noteAt('bob', s.bobNote)];
        return (
          <FlowDiagram
            width={720}
            height={344}
            nodes={nodes}
            edges={edges}
            notes={notes}
            packets={s.packets}
            active={s.active}
            stepKey={i}
            label="Alice removes Bob, a new document is added, and a stale cache still lets Bob in until a freshness token forces a fresh check"
          />
        );
      }}
    </AnimFrame>
  );
}
