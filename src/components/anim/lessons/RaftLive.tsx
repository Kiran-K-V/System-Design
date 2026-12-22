import { useEffect, useReducer, useRef, useState } from 'react';
import { Seg } from './CacheWidgetFrame';
import RaftCluster from './RaftCluster';
import { act, leaders, nameOf, nextEventAt, run, type Action, type Cluster } from './raftSim.ts';
import { describe, sandboxCluster, SCENES } from './raftScenes.ts';

const FREE = 'free';
const TABS = [...SCENES.map(({ id, label }) => ({ id, label })), { id: FREE, label: 'Free play' }];
const SPEEDS = [
  { id: 0.5, label: '0.5x' },
  { id: 1, label: '1x' },
  { id: 2, label: '2x' },
];
/** Simulated milliseconds per real second at 1x: a message flight takes about half a second. */
const SIM_MS_PER_SEC = 32;

/** `ready`: beat not started. `saw`: beat finished, its explanation is on screen. */
type Phase = 'ready' | 'running' | 'paused' | 'saw';

interface State {
  tab: string;
  beat: number;
  phase: Phase;
  now: Cluster;
  /** The cluster at the start of each beat reached so far. */
  starts: Cluster[];
}

type Event = { type: 'open'; tab: string } | { type: 'main' } | { type: 'back' } | { type: 'takeOver' } | { type: 'nextEvent' } | { type: 'advance'; ms: number } | { type: 'do'; action: Action };

const sceneOf = (s: State) => SCENES.find((x) => x.id === s.tab);

function open(tab: string): State {
  const now = SCENES.find((x) => x.id === tab)?.setup() ?? sandboxCluster();
  return { tab, beat: 0, phase: tab === FREE ? 'paused' : 'ready', now, starts: [now] };
}

function begin(s: State): State {
  const start = s.starts[s.beat];
  const actions = sceneOf(s)?.beats[s.beat].act?.(start) ?? [];
  return { ...s, phase: 'running', now: actions.reduce(act, start) };
}

function simulate(s: State, until: number): State {
  const beat = sceneOf(s)?.beats[s.beat];
  if (!beat) return { ...s, now: run(s.now, until) };
  const start = s.starts[s.beat];
  const now = run(s.now, until, (c) => beat.done(c, start));
  return { ...s, now, phase: beat.done(now, start) ? 'saw' : s.phase };
}

function reduce(s: State, e: Event): State {
  switch (e.type) {
    case 'open':
      return open(e.tab);
    case 'takeOver':
      return { ...open(FREE), now: s.now };
    case 'main':
      if (s.phase === 'running') return { ...s, phase: 'paused' };
      if (s.phase === 'paused') return { ...s, phase: 'running' };
      if (s.phase === 'ready') return begin(s);
      if (s.beat + 1 >= (sceneOf(s)?.beats.length ?? 0)) return begin(open(s.tab));
      return begin({ ...s, beat: s.beat + 1, starts: [...s.starts.slice(0, s.beat + 1), s.now] });
    case 'back': {
      const beat = s.phase === 'ready' ? Math.max(0, s.beat - 1) : s.beat;
      return { ...s, beat, phase: 'ready', now: s.starts[beat] };
    }
    case 'nextEvent': {
      const live = s.phase === 'ready' ? begin(s) : s;
      return simulate({ ...live, phase: 'paused' }, nextEventAt(live.now));
    }
    case 'advance':
      return s.phase === 'running' ? simulate(s, s.now.t + e.ms) : s;
    case 'do':
      return { ...s, now: act(s.now, e.action) };
  }
}

const btn = 'h-11 rounded-lg border border-line px-3 text-sm transition-colors hover:border-accent/50 disabled:opacity-30 sm:h-9';

export default function RaftLive() {
  const [s, send] = useReducer(reduce, SCENES[0].id, open);
  const [speed, setSpeed] = useState(1);
  const frame = useRef<HTMLElement>(null);
  const [narrow, setNarrow] = useState(false);
  const running = s.phase === 'running';

  useEffect(() => {
    const phone = window.matchMedia('(max-width: 639px)');
    const update = () => setNarrow(phone.matches);
    update();
    phone.addEventListener('change', update);
    return () => phone.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    let visible = true;
    const watcher = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (frame.current) watcher.observe(frame.current);
    const loop = (t: number) => {
      const ms = (Math.min(100, t - last) / 1000) * SIM_MS_PER_SEC * speed;
      last = t;
      if (visible && ms > 0) send({ type: 'advance', ms });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      watcher.disconnect();
    };
  }, [running, speed]);

  const scene = sceneOf(s);
  const beat = scene?.beats[s.beat];
  const start = s.starts[s.beat];
  const finished = !!scene && s.phase === 'saw' && s.beat === scene.beats.length - 1;
  const caption = !beat ? describe(s.now) : s.phase === 'saw' ? beat.saw(s.now, start) : beat.watch(start);
  const main = running ? 'Pause' : s.phase === 'paused' ? 'Play' : s.phase === 'ready' ? 'Start' : finished ? 'Replay' : 'Continue';
  const cut = s.now.servers.some((x) => x.cutOff);

  return (
    <figure ref={frame} className="not-prose my-8 overflow-hidden rounded-2xl border border-line bg-surface/40" aria-label="Live Raft cluster">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <span className="text-[15px] font-semibold">Raft, live</span>
        {scene && (
          <span className="text-[13px] tabular-nums text-muted">
            Part {s.beat + 1} / {scene.beats.length}
          </span>
        )}
      </div>
      <div className="border-b border-line px-3 py-2.5">
        <Seg label="Scenario" value={s.tab} options={TABS} onChange={(tab) => send({ type: 'open', tab })} />
      </div>

      <div className="bg-bg px-2 py-4 sm:px-4 [&>svg]:!min-w-0">
        <RaftCluster c={s.now} narrow={narrow} onServer={scene ? undefined : (x) => send({ type: 'do', action: { type: x.up ? 'crash' : 'restart', id: x.id } })} />
      </div>

      <figcaption aria-live="polite" className="m-3 min-h-[7rem] rounded-xl border border-line bg-surface px-4 py-3.5 text-[0.95rem] leading-relaxed sm:min-h-[6rem]">
        {scene && <span className="mb-1 block text-[13px] font-semibold text-accent">{s.phase === 'saw' ? 'What happened' : 'Watch'}</span>}
        {caption}
      </figcaption>

      <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
        <button type="button" onClick={() => send({ type: 'main' })} className="h-11 min-w-24 rounded-lg bg-accent px-3.5 text-sm font-medium text-on-accent hover:opacity-90 sm:h-9">
          {main}
        </button>
        <button type="button" className={btn} disabled={s.phase === 'saw'} onClick={() => send({ type: 'nextEvent' })}>
          Next event
        </button>
        {scene ? (
          <button type="button" className={btn} disabled={s.beat === 0 && s.phase === 'ready'} onClick={() => send({ type: 'back' })}>
            Back
          </button>
        ) : (
          <button type="button" className={btn} onClick={() => send({ type: 'open', tab: FREE })}>
            Reset
          </button>
        )}
        {finished && (
          <button type="button" className={btn} onClick={() => send({ type: 'takeOver' })}>
            Take over from here
          </button>
        )}
        <div className="ml-auto">
          <Seg label="Speed" value={speed} options={SPEEDS} onChange={setSpeed} />
        </div>
      </div>

      {!scene && (
        <div className="space-y-3 border-t border-line px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {leaders(s.now).map((l) => (
              <button key={l.id} type="button" className={btn} onClick={() => send({ type: 'do', action: { type: 'write', id: l.id } })}>
                Write to {nameOf(l.id)}
              </button>
            ))}
            {leaders(s.now).length === 0 && <span className="flex h-11 items-center text-sm text-muted sm:h-9">No leader, so nobody accepts a write.</span>}
            {cut && (
              <button type="button" className={btn} onClick={() => send({ type: 'do', action: { type: 'heal' } })}>
                Heal the network
              </button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-5">
            {s.now.servers.map((x) => (
              <div key={x.id} role="group" aria-label={nameOf(x.id)} className="flex items-center gap-2 sm:flex-col sm:items-stretch">
                <span className="w-8 text-sm font-semibold sm:w-auto">{nameOf(x.id)}</span>
                <button type="button" className={`${btn} flex-1 sm:flex-none`} onClick={() => send({ type: 'do', action: { type: x.up ? 'crash' : 'restart', id: x.id } })}>
                  {x.up ? 'Crash' : 'Restart'}
                </button>
                <button type="button" className={`${btn} flex-1 sm:flex-none`} onClick={() => send({ type: 'do', action: { type: x.cutOff ? 'rejoin' : 'cut', id: x.id } })}>
                  {x.cutOff ? 'Rejoin' : 'Cut off'}
                </button>
              </div>
            ))}
          </div>
          <ol className="min-h-[7.5rem] space-y-1 text-sm" aria-label="Latest events">
            {[...s.now.notes].reverse().map((n) => (
              <li key={n.id} className="flex gap-2">
                <span aria-hidden="true" style={{ color: `var(--${n.tone})` }}>
                  ●
                </span>
                {n.text}
              </li>
            ))}
          </ol>
        </div>
      )}

      <p className="border-t border-line px-4 py-3 text-[13px] leading-relaxed text-muted">
        Ring: time left on the election timer. Moving marks: ? asks for a vote, a letter is a new entry, a small dot is a heartbeat or its answer, ✓ is yes, ✕ is no or lost. Boxes under a server are its log: solid is committed, dashed is not yet.
        Timers use the 150–300 ms range from the Raft paper. Heartbeats every 50 ms and message delays of 12–20 ms are example values. At 1x, time runs about 30 times slower than real time.
      </p>
    </figure>
  );
}
