import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

/**
 * A scripted, illustrative run of two file calls. The three-part grep (coarse database filter, prefetch, fine in-memory filter)
 * follows the Mintlify ChromaFs write-up. The mount table follows the Deep Agents router. File names and results are made up.
 */
type Key = 'agent' | 'router' | 'c1' | 'c2' | 'c3' | 'result' | 'store';
type Arrow = 'ar' | 'r1' | 'r2' | null;

interface S {
  caption: string;
  call: string;
  active: Key;
  done: Key[];
  hit: number;
  arrow: Arrow;
  result: string;
}

const STEPS: S[] = [
  {
    caption: 'The agent makes one call: search for "auth" in everything under /docs. It sees a tool name and a path. It does not know what sits behind /docs. This run is scripted and illustrative.',
    call: 'grep -r "auth" /docs', active: 'agent', done: [], hit: -1, arrow: null, result: '',
  },
  {
    caption: 'The router compares the path with its mount table, a list of path prefixes. /docs matches the first row, so the call goes to the ChromaFs-style backend. The tree the agent sees was already cut down to the paths this user may read.',
    call: 'grep -r "auth" /docs', active: 'router', done: ['agent'], hit: 0, arrow: 'ar', result: '',
  },
  {
    caption: 'Pass one, the coarse filter. The backend asks the database for chunks of text that contain "auth". This is fast but rough. A matching chunk only might hold a matching line. It does not give exact lines yet.',
    call: 'grep -r "auth" /docs', active: 'c1', done: ['agent', 'router'], hit: 0, arrow: 'r1', result: '',
  },
  {
    caption: 'Prefetch. The backend copies all those chunks into a cache in one batch. A cache is a fast short-term store in memory. The next pass then needs no more database calls.',
    call: 'grep -r "auth" /docs', active: 'c2', done: ['agent', 'router', 'c1'], hit: 0, arrow: 'r1', result: '',
  },
  {
    caption: 'Pass two, the fine filter. A normal grep runs over the cached chunks, in memory. It applies the exact pattern and keeps only the lines that really match.',
    call: 'grep -r "auth" /docs', active: 'c3', done: ['agent', 'router', 'c1', 'c2'], hit: 0, arrow: 'r1', result: '',
  },
  {
    caption: 'The result goes back as plain lines, each with its path. The shape is the same as a grep on a local folder. The agent cannot tell that a database did the work.',
    call: 'grep -r "auth" /docs', active: 'result', done: ['agent', 'router', 'c1', 'c2', 'c3'], hit: 0, arrow: null, result: 'docs/auth.md:12: send a bearer token',
  },
  {
    caption: 'A new call: read a file under /memories. The same router checks the same table. This time the /memories row matches. When two prefixes both match, the longer one wins.',
    call: 'read /memories/prefs.md', active: 'router', done: ['agent'], hit: 1, arrow: 'ar', result: '',
  },
  {
    caption: 'A store backend answers. It is a different kind of backend, and it can be written to as well. The reply still has the same shape as before. That is the whole idea: one interface, many backends.',
    call: 'read /memories/prefs.md', active: 'store', done: ['agent', 'router'], hit: 1, arrow: 'r2', result: 'prefs.md: answers short, tests with pytest',
  },
];

const ROWS = ['/docs -> ChromaFs', '/memories -> store', '/workspace -> disk'];
const SUBS: { k: Key; label: string }[] = [
  { k: 'c1', label: '1 coarse filter (DB)' },
  { k: 'c2', label: '2 prefetch to cache' },
  { k: 'c3', label: '3 fine filter (memory)' },
];

export default function Ai6FsRoute() {
  return (
    <AnimFrame title="One file call, routed to a backend (illustrative)" steps={STEPS} interval={5200}>
      {(i, s) => {
        const tone = (k: Key) => (s.active === k ? 'var(--accent)' : s.done.includes(k) ? 'var(--ok)' : 'var(--muted)');
        const fill = (k: Key) => (s.active === k ? 'var(--accent)' : undefined);
        const w = (k: Key) => (s.active === k ? 2.2 : 1.4);
        const inChroma = s.active === 'c1' || s.active === 'c2' || s.active === 'c3';
        return (
          <SketchSvg width={720} height={456} label={`Step ${i + 1}: ${s.call}`}>
            <SketchBox cx={360} cy={30} w={660} h={44} r={8} seed={seedOf('fr-call')} stroke="var(--fg)" />
            <HandText x={360} y={30} size={TEXT_SIZES.label} mono color="var(--fg)">{`call: ${s.call}`}</HandText>

            <SketchBox cx={85} cy={200} w={110} h={60} r={8} seed={seedOf('fr-agent')} stroke={tone('agent')} fill={fill('agent')} strokeWidth={w('agent')} />
            <HandText x={85} y={200} size={TEXT_SIZES.label} color="var(--fg)">Agent</HandText>

            <SketchBox cx={290} cy={200} w={200} h={190} r={8} seed={seedOf('fr-router')} stroke={tone('router')} fill={fill('router')} strokeWidth={w('router')} />
            <HandText x={290} y={125} size={TEXT_SIZES.heading} color="var(--muted)">Router: mount table</HandText>
            {ROWS.map((r, k) => (
              <g key={r}>
                <SketchBox cx={290} cy={170 + k * 40} w={180} h={34} r={6} seed={seedOf(`fr-row${k}`)} stroke={s.hit === k ? 'var(--accent)' : 'var(--muted)'} strokeWidth={s.hit === k ? 2.2 : 1.4} fill={s.hit === k ? 'var(--accent)' : undefined} />
                <HandText x={290} y={170 + k * 40} size={TEXT_SIZES.note} mono color="var(--fg)">{r}</HandText>
              </g>
            ))}

            <SketchBox cx={580} cy={190} w={240} h={210} r={8} seed={seedOf('fr-chroma')} stroke={inChroma ? 'var(--accent)' : 'var(--muted)'} />
            <HandText x={580} y={106} size={TEXT_SIZES.heading} color="var(--muted)">ChromaFs-style, read-only</HandText>
            {SUBS.map((sub, k) => (
              <g key={sub.k}>
                <SketchBox cx={580} cy={150 + k * 58} w={212} h={44} r={8} seed={seedOf(`fr-sub${k}`)} stroke={tone(sub.k)} fill={fill(sub.k)} strokeWidth={w(sub.k)} />
                <HandText x={580} y={150 + k * 58} size={TEXT_SIZES.label} color="var(--fg)">{sub.label}</HandText>
              </g>
            ))}

            <SketchBox cx={580} cy={350} w={240} h={76} r={8} seed={seedOf('fr-store')} stroke={tone('store')} fill={fill('store')} strokeWidth={w('store')} />
            <HandText x={580} y={335} size={TEXT_SIZES.label} color="var(--fg)">Store backend</HandText>
            <HandText x={580} y={363} size={TEXT_SIZES.note} color="var(--muted)">read and write</HandText>

            {s.arrow === 'ar' && <SketchArrow points={[[146, 200], [186, 200]]} stroke="var(--accent)" strokeWidth={2.2} seed={seedOf('fr-a1')} />}
            {s.arrow === 'r1' && <SketchArrow points={[[394, 170], [458, 170]]} stroke="var(--accent)" strokeWidth={2.2} seed={seedOf('fr-a2')} />}
            {s.arrow === 'r2' && <SketchArrow points={[[394, 210], [430, 340], [458, 350]]} stroke="var(--accent)" strokeWidth={2.2} seed={seedOf('fr-a3')} />}

            <SketchBox cx={360} cy={428} w={660} h={40} r={8} seed={seedOf('fr-result')} stroke={s.result ? tone('result') : 'var(--muted)'} dashed={!s.result} fill={s.active === 'result' ? 'var(--accent)' : undefined} strokeWidth={s.active === 'result' ? 2.2 : 1.4} />
            <HandText x={360} y={428} size={TEXT_SIZES.note} mono color={s.result ? 'var(--fg)' : 'var(--muted)'}>{s.result ? `result: ${s.result}` : 'result: waiting'}</HandText>
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
