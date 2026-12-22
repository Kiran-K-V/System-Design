import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { Seg } from './lessons/CacheWidgetFrame';
import type { Scene, Sim } from './sim.ts';

const FREE = 'free';
const SPEEDS = [
  { id: 0.5, label: '0.5x' },
  { id: 1, label: '1x' },
  { id: 2, label: '2x' },
];

/** `ready`: beat not started. `saw`: beat finished, its explanation is on screen. */
type Phase = 'ready' | 'running' | 'paused' | 'saw';

interface State<S> {
  tab: string;
  beat: number;
  phase: Phase;
  now: S;
  /** The simulation at the start of each beat reached so far. */
  starts: S[];
}

type Event<A> = { type: 'open'; tab: string } | { type: 'main' } | { type: 'back' } | { type: 'takeOver' } | { type: 'nextEvent' } | { type: 'advance'; ms: number } | { type: 'do'; action: A };

interface Model<S extends { t: number }, A> {
  sim: Sim<S, A>;
  scenes: Scene<S, A>[];
  /** Start of free play. */
  free: () => S;
}

function makeReducer<S extends { t: number }, A>({ sim, scenes, free }: Model<S, A>) {
  const sceneOf = (s: State<S>) => scenes.find((x) => x.id === s.tab);

  function open(tab: string): State<S> {
    const now = scenes.find((x) => x.id === tab)?.setup() ?? free();
    return { tab, beat: 0, phase: tab === FREE ? 'paused' : 'ready', now, starts: [now] };
  }

  function begin(s: State<S>): State<S> {
    const start = s.starts[s.beat];
    const actions = sceneOf(s)?.beats[s.beat].act?.(start) ?? [];
    return { ...s, phase: 'running', now: actions.reduce(sim.act, start) };
  }

  function simulate(s: State<S>, until: number): State<S> {
    const beat = sceneOf(s)?.beats[s.beat];
    if (!beat) return { ...s, now: sim.run(s.now, until) };
    const start = s.starts[s.beat];
    const now = sim.run(s.now, until, (x) => beat.done(x, start));
    return { ...s, now, phase: beat.done(now, start) ? 'saw' : s.phase };
  }

  function reduce(s: State<S>, e: Event<A>): State<S> {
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
        return simulate({ ...live, phase: 'paused' }, sim.nextEventAt(live.now));
      }
      case 'advance':
        return s.phase === 'running' ? simulate(s, s.now.t + e.ms) : s;
      case 'do':
        return { ...s, now: sim.act(s.now, e.action) };
    }
  }
  return { open, reduce };
}

export const simButton = 'h-11 rounded-lg border border-line px-3 text-sm transition-colors hover:border-accent/50 disabled:opacity-30 sm:h-9';

interface View<S, A> {
  now: S;
  narrow: boolean;
  /** Set only in free play, where the reader may act on the simulation. */
  act?: (a: A) => void;
}

interface Props<S extends { t: number }, A> {
  title: string;
  /** Must be a constant from module scope. */
  model: Model<S, A>;
  /** Simulated milliseconds per real second at 1x. */
  msPerSec: number;
  describe: (s: S) => string;
  legend: ReactNode;
  children: (v: View<S, A>) => ReactNode;
  controls: (v: { now: S; act: (a: A) => void }) => ReactNode;
}

/** Player for live simulations: scenario tabs, clock, captions and free play. The widget supplies the drawing. */
export default function SimPlayer<S extends { t: number }, A>({ title, model, msPerSec, describe, legend, children, controls }: Props<S, A>) {
  const { scenes } = model;
  const [{ open, reduce }] = useState(() => makeReducer(model));
  const [s, send] = useReducer(reduce, scenes[0].id, open);
  const [speed, setSpeed] = useState(1);
  const [narrow, setNarrow] = useState(false);
  const frame = useRef<HTMLElement>(null);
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
    const watcher = new IntersectionObserver((entries) => (visible = entries[entries.length - 1].isIntersecting));
    if (frame.current) watcher.observe(frame.current);
    const loop = (t: number) => {
      const ms = (Math.min(100, t - last) / 1000) * msPerSec * speed;
      last = t;
      if (visible && ms > 0) send({ type: 'advance', ms });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      watcher.disconnect();
    };
  }, [running, speed, msPerSec]);

  const scene = scenes.find((x) => x.id === s.tab);
  const beat = scene?.beats[s.beat];
  const start = s.starts[s.beat];
  const finished = !!scene && s.phase === 'saw' && s.beat === scene.beats.length - 1;
  const caption = !beat ? describe(s.now) : s.phase === 'saw' ? beat.saw(s.now, start) : beat.watch(start);
  const main = running ? 'Pause' : s.phase === 'paused' ? 'Play' : s.phase === 'ready' ? 'Start' : finished ? 'Replay' : 'Continue';
  const act = (action: A) => send({ type: 'do', action });

  return (
    <figure ref={frame} className="not-prose my-8 overflow-hidden rounded-2xl border border-line bg-surface/40" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <span className="text-[15px] font-semibold">{title}</span>
        {scene && (
          <span className="text-[13px] tabular-nums text-muted">
            Part {s.beat + 1} / {scene.beats.length}
          </span>
        )}
      </div>
      <div className="border-b border-line px-3 py-2.5">
        <Seg label="Scenario" value={s.tab} options={[...scenes, { id: FREE, label: 'Free play' }]} onChange={(tab) => send({ type: 'open', tab })} />
      </div>

      <div className="bg-bg px-2 py-4 sm:px-4 [&>svg]:!min-w-0">{children({ now: s.now, narrow, act: scene ? undefined : act })}</div>

      <figcaption aria-live={scene ? 'polite' : 'off'} className="m-3 min-h-[8.5rem] rounded-xl border border-line bg-surface px-4 py-3.5 text-[0.95rem] leading-relaxed sm:min-h-[7.5rem]">
        {scene && <span className="mb-1 block text-[13px] font-semibold text-accent">{s.phase === 'saw' ? 'What happened' : 'Watch'}</span>}
        {caption}
      </figcaption>

      <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
        <button type="button" onClick={() => send({ type: 'main' })} className="h-11 min-w-24 rounded-lg bg-accent px-3.5 text-sm font-medium text-on-accent hover:opacity-90 sm:h-9">
          {main}
        </button>
        <button type="button" className={simButton} disabled={s.phase === 'saw'} onClick={() => send({ type: 'nextEvent' })}>
          Next event
        </button>
        {scene ? (
          <button type="button" className={simButton} disabled={s.beat === 0 && s.phase === 'ready'} onClick={() => send({ type: 'back' })}>
            Back
          </button>
        ) : (
          <button type="button" className={simButton} onClick={() => send({ type: 'open', tab: FREE })}>
            Reset
          </button>
        )}
        {finished && scene.takeOver !== false && (
          <button type="button" className={simButton} onClick={() => send({ type: 'takeOver' })}>
            Take over from here
          </button>
        )}
        <div className="ml-auto">
          <Seg label="Speed" value={speed} options={SPEEDS} onChange={setSpeed} />
        </div>
      </div>

      {!scene && <div className="space-y-3 border-t border-line px-3 py-3">{controls({ now: s.now, act })}</div>}

      <p className="border-t border-line px-4 py-3 text-[13px] leading-relaxed text-muted">{legend}</p>
    </figure>
  );
}
