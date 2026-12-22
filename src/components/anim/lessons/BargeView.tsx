import { memo, type ReactNode } from 'react';
import { HandText, SketchArrow, SketchBox, SketchSvg, seedOf } from '../sketch';
import { FALL_MS, GAP_MS, SETTLE_MS, stored, type CallerSound, type Entry, type Phase, type World } from './bargeSim.ts';

interface Layout {
  width: number;
  /** Where "now" is, and pixels per millisecond of audio. */
  now: number;
  scale: number;
  pill: number;
}
const WIDE: Layout = { width: 720, now: 290, scale: 0.14, pill: 128 };
const NARROW: Layout = { width: 380, now: 132, scale: 0.128, pill: 80 };

const HEIGHT = 294;
const CALLER_Y = 104;
const AGENT_Y = 222;
/** Half the height of a track lane. */
const LANE = 36;
const PAD = 8;

const PHASES: { id: Phase; label: string; tone: string }[] = [
  { id: 'listening', label: 'Listening', tone: 'var(--accent)' },
  { id: 'thinking', label: 'Thinking', tone: 'var(--accent)' },
  { id: 'speaking', label: 'Speaking', tone: 'var(--accent)' },
  { id: 'paused', label: 'Paused', tone: 'var(--warn)' },
];

/** The parts that never move. Memoized so rough.js does not redraw them on every frame. */
const Backdrop = memo(function Backdrop({ g, phase }: { g: Layout; phase: Phase }) {
  const step = (g.width - 2 * PAD - g.pill) / 3;
  return (
    <>
      {PHASES.map((p, i) => {
        const x = PAD + g.pill / 2 + i * step;
        const on = p.id === phase;
        return (
          <g key={p.id}>
            <SketchBox cx={x} cy={22} w={g.pill} h={32} r={8} seed={seedOf(`barge-state-${p.id}`)} stroke={on ? p.tone : 'var(--border)'} strokeWidth={on ? 2.2 : 1.4} fill={on ? p.tone : undefined} />
            <HandText x={x} y={23} size={g === NARROW ? 14 : 16} color={on ? 'var(--fg)' : 'var(--muted)'}>
              {p.label}
            </HandText>
          </g>
        );
      })}
      {[CALLER_Y, AGENT_Y].map((y) => (
        <SketchBox key={y} cx={g.width / 2} cy={y} w={g.width - 4} h={2 * LANE} r={8} seed={seedOf(`barge-lane-${y}`)} stroke="var(--border)" />
      ))}
      <SketchArrow points={[[g.now, 66], [g.now, AGENT_Y + LANE + 6]]} head="none" seed={seedOf('barge-now')} stroke="var(--accent)" strokeWidth={2.2} />
      <HandText x={g.now} y={56} size={16} color="var(--accent)">
        now
      </HandText>
      <HandText x={g.now - 12} y={AGENT_Y + LANE + 18} size={14} anchor="end" color="var(--muted)">
        {'← played'}
      </HandText>
    </>
  );
});

/** Bar heights that are stable for one word. */
function bars(word: string, width: number, loud: number) {
  let seed = seedOf(word);
  const n = Math.max(3, Math.floor((width - 6) / 5));
  return Array.from({ length: n }, (_, i) => {
    seed = (Math.imul(seed, 48271) >>> 0) % 2147483647;
    const swell = 0.45 + 0.55 * Math.sin((Math.PI * (i + 0.5)) / n);
    return { x: 3 + ((width - 6) * (i + 0.5)) / n, h: Math.max(3, loud * swell * (0.45 + (seed % 100) / 180)) };
  });
}

type Look = 'queued' | 'playing' | 'played' | 'lost' | 'cut' | 'dropped' | 'caller' | 'noise';
const LOOK: Record<Look, { bar: string; box: string; fill: string; text: string; dash?: string }> = {
  queued: { bar: 'var(--muted)', box: 'var(--muted)', fill: 'none', text: 'var(--muted)', dash: '4 4' },
  playing: { bar: 'var(--accent)', box: 'var(--accent)', fill: 'color-mix(in srgb, var(--accent) 16%, var(--bg))', text: 'var(--fg)' },
  played: { bar: 'var(--ok)', box: 'var(--ok)', fill: 'color-mix(in srgb, var(--ok) 14%, var(--bg))', text: 'var(--fg)' },
  lost: { bar: 'var(--bad)', box: 'var(--bad)', fill: 'color-mix(in srgb, var(--bad) 14%, var(--bg))', text: 'var(--bad)' },
  cut: { bar: 'var(--warn)', box: 'var(--warn)', fill: 'none', text: 'var(--warn)' },
  dropped: { bar: 'var(--bad)', box: 'var(--bad)', fill: 'var(--bg)', text: 'var(--bad)', dash: '4 4' },
  caller: { bar: 'var(--fg)', box: 'var(--fg)', fill: 'color-mix(in srgb, var(--fg) 8%, var(--bg))', text: 'var(--fg)' },
  noise: { bar: 'var(--warn)', box: 'var(--warn)', fill: 'color-mix(in srgb, var(--warn) 14%, var(--bg))', text: 'var(--warn)' },
};

/** One word of audio: waveform bars in a frame, with the word below. `shown` clips the audio that is not said yet. */
function Chunk({ g, x, y, ms, word, look, shown = ms, label = word, opacity = 1 }: { g: Layout; x: number; y: number; ms: number; word: string; look: Look; shown?: number; label?: string; opacity?: number }) {
  const w = ms * g.scale - 2;
  const visible = shown * g.scale - 2;
  if (x > g.width || x + w < 0 || visible <= 1) return null;
  const c = LOOK[look];
  const mid = x + w / 2;
  // The text is left out near the edges, so that no word is ever half a word.
  const half = label.length * 3.9;
  const readable = mid - half > PAD && mid + half < g.width - PAD;
  return (
    <g opacity={opacity}>
      <rect x={x.toFixed(1)} y={y - 27} width={Math.min(w, visible).toFixed(1)} height={36} rx={6} fill={c.fill} stroke={c.box} strokeWidth={look === 'playing' ? 2.2 : 1.2} strokeDasharray={c.dash} />
      {bars(word, w, look === 'noise' && word === 'cough' ? 30 : 24).map(
        (b) =>
          b.x < visible && <rect key={b.x} x={(x + b.x - 1.25).toFixed(1)} y={(y - 9 - b.h / 2).toFixed(1)} width={2.5} height={b.h.toFixed(1)} rx={1.2} fill={c.bar} />,
      )}
      {readable && label && (
        <HandText x={+mid.toFixed(1)} y={y + 22} size={14} color={c.text} halo>
          {label}
        </HandText>
      )}
    </g>
  );
}

function Cross({ x, y }: { x: number; y: number }) {
  const d = `M${x - 7} ${y - 7}l14 14M${x + 7} ${y - 7}l-14 14`;
  return (
    <g strokeLinecap="round">
      <path d={d} stroke="var(--bg)" strokeWidth={7} />
      <path d={d} stroke="var(--bad)" strokeWidth={2.8} />
    </g>
  );
}

const ease = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;

function Caller({ g, s, t }: { g: Layout; s: CallerSound; t: number }) {
  return (
    <>
      {s.words.map(
        (word) =>
          word.from < t && (
            <Chunk
              key={word.from}
              g={g}
              x={g.now - (t - word.from) * g.scale}
              y={CALLER_Y}
              ms={word.ms}
              shown={Math.min(t, word.to) - word.from}
              word={word.word}
              label={t >= word.to && word.to - word.from > 0.7 * word.ms ? word.word : ''}
              look={s.kind === 'speech' ? 'caller' : 'noise'}
            />
          ),
      )}
    </>
  );
}

function AgentTrack({ g, w }: { g: Layout; w: World }) {
  const { t, pause } = w;
  // At a pause the cut word goes back to the queue, so the queue slides to "now" instead of jumping.
  const slide = pause ? pause.held * (1 - ease((t - pause.at) / SETTLE_MS)) : 0;
  let ahead = w.playing === null ? -slide : -(t - w.playing);
  return (
    <>
      {w.past.map((p) => {
        const x = g.now - (t - p.from) * g.scale;
        const width = p.ms * g.scale - 2;
        const cutWidth = (p.to - p.from) * g.scale;
        return (
          <g key={p.id}>
            <Chunk g={g} x={x} y={AGENT_Y} ms={p.ms} word={p.word} shown={p.to - p.from} label={p.cut ? '' : p.word} look={p.cut ? 'cut' : p.talkedOver ? 'lost' : 'played'} />
            {p.talkedOver && x + width / 2 > 12 && x < g.width && <Cross x={x + width / 2} y={AGENT_Y - 9} />}
            {p.cut && x + cutWidth > 4 && <path d={`M${x + cutWidth + 1} ${AGENT_Y - 31}l-5 14 6 8 -5 15`} fill="none" stroke="var(--warn)" strokeWidth={2} />}
          </g>
        );
      })}
      {w.queue.map((q, i) => {
        const x = g.now + ahead * g.scale;
        ahead += q.ms;
        return <Chunk key={q.id} g={g} x={x} y={AGENT_Y} ms={q.ms} word={q.word} look={i === 0 && w.playing !== null ? 'playing' : 'queued'} opacity={ease((t - q.at) / 150)} />;
      })}
      {w.fallen.map((f) => {
        const p = (t - f.at) / FALL_MS;
        const x = g.now + f.ahead * g.scale;
        if (p >= 1 || x > g.width) return null;
        const width = f.ms * g.scale - 2;
        // Words farther from "now" start to fall a little later.
        const k = Math.min(1, Math.max(0, (p - Math.min(0.3, f.ahead / 12000)) / 0.7));
        return (
          <g key={f.id} transform={`translate(0 ${(k * k * 70).toFixed(1)}) rotate(${(k * ((f.i % 3) - 1) * 14).toFixed(1)} ${(x + width / 2).toFixed(1)} ${AGENT_Y})`} opacity={(1 - k * k).toFixed(2)}>
            <Chunk g={g} x={x} y={AGENT_Y} ms={f.ms} word={f.word} look="dropped" />
            {x + width / 2 < g.width - 8 && <Cross x={x + width / 2} y={AGENT_Y - 9} />}
          </g>
        );
      })}
    </>
  );
}

const TONE = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)', accent: 'var(--accent)', muted: 'var(--muted)' } as const;

const NEXT_W = 62;

function Tracks({ g, w }: { g: Layout; w: World }) {
  const waiting = w.queue.length - (w.playing !== null ? 1 : 0);
  const narrow = g === NARROW;
  const nextName = w.next && { speech: 'words', cough: 'a cough', mmhm: 'mm-hm' }[w.next.kind];
  // A waiting press sits on the track where it will start, and moves in to "now" with the sound.
  const nextIn = w.live ? w.live.endAt - w.t + GAP_MS : w.next ? w.next.at - w.t : 0;
  const nextX = Math.min(g.now + 4 + nextIn * g.scale, g.width - PAD - NEXT_W);
  // Dropped words fall through this label, so it gives way.
  const since = w.fallen.length ? w.t - w.fallen[0].at : FALL_MS;
  const axis = 1 - ease(since / 150) + ease((since - FALL_MS + 150) / 150);
  const left = w.pause ? Math.max(0, w.pause.until - w.t) / (w.pause.until - w.pause.at) : 0;
  return (
    <SketchSvg width={g.width} height={HEIGHT} label={`Audio of one call. State: ${w.phase}. The caller track is above the agent track. ${waiting} agent words are written and not yet played.`}>
      <Backdrop g={g} phase={w.phase} />
      <HandText x={PAD + 2} y={57} size={16} anchor="start">
        Caller
      </HandText>
      {nextName && (
        <g>
          <rect x={nextX} y={CALLER_Y - 27} width={NEXT_W} height={54} rx={6} fill="var(--bg)" stroke="var(--accent)" strokeWidth={1.6} strokeDasharray="4 4" />
          <HandText x={nextX + NEXT_W / 2} y={CALLER_Y - 9} size={14} color="var(--accent)">
            next:
          </HandText>
          <HandText x={nextX + NEXT_W / 2} y={CALLER_Y + 10} size={14} color="var(--accent)">
            {nextName}
          </HandText>
        </g>
      )}
      <g opacity={axis}>
        <HandText x={g.now + 12} y={AGENT_Y + LANE + 18} size={14} anchor="start" color="var(--muted)">
          {'not yet played'}
        </HandText>
      </g>
      <HandText x={PAD + 2} y={AGENT_Y - LANE - 11} size={16} anchor="start">
        Agent
      </HandText>
      {waiting > 0 && (
        <HandText x={g.width - PAD - 2} y={AGENT_Y - LANE - 11} size={14} anchor="end" color={w.pause ? 'var(--warn)' : 'var(--muted)'}>
          {narrow ? `${waiting} words waiting` : `written, not played: ${waiting} ${waiting === 1 ? 'word' : 'words'}`}
        </HandText>
      )}
      {waiting <= 0 && w.droppedWords > 0 && (
        <HandText x={g.width - PAD - 2} y={AGENT_Y - LANE - 11} size={14} anchor="end" color="var(--bad)">
          {`✕ dropped: ${w.droppedWords} ${w.droppedWords === 1 ? 'word' : 'words'}`}
        </HandText>
      )}
      {w.mark && (
        <HandText x={g.now + 10} y={157} size={narrow ? 14 : 16} anchor="start" color={TONE[w.mark.tone]}>
          {w.mark.text}
        </HandText>
      )}
      {w.pause && (
        <g>
          <HandText x={g.now - 10} y={157} size={14} anchor="end" color="var(--warn)">
            {narrow ? 'wait' : 'waiting for words'}
          </HandText>
          <rect x={g.now - (narrow ? 118 : 224)} y={153} width={70} height={8} rx={4} fill="none" stroke="var(--warn)" />
          <rect x={g.now - (narrow ? 118 : 224)} y={153} width={(70 * left).toFixed(1)} height={8} rx={4} fill="var(--warn)" />
        </g>
      )}
      {w.caller.map((s) => (
        <Caller key={s.id} g={g} s={s} t={w.t} />
      ))}
      <AgentTrack g={g} w={w} />
      {w.phase === 'thinking' && !w.queue.length && (
        <HandText x={g.now + 14} y={AGENT_Y} size={14} anchor="start" color="var(--muted)">
          model is starting…
        </HandText>
      )}
    </SketchSvg>
  );
}

function AgentLine({ e, rules }: { e: Extract<Entry, { who: 'agent' }>; rules: World['rules'] }) {
  return (
    <>
      {e.words.slice(0, e.written).map((word, i) => {
        const heard = i < e.heard;
        const lost = e.talkedOver.includes(i);
        const cls = lost
          ? 'text-[var(--bad)] underline decoration-wavy underline-offset-4'
          : heard
            ? 'text-[var(--fg)]'
            : e.cancelled
              ? 'text-[var(--muted)] line-through decoration-[var(--bad)] decoration-2'
              : rules === 'naive'
                ? 'text-[var(--fg)]'
                : 'text-[var(--muted)]';
        return (
          <span key={i} className={cls}>
            {word}{' '}
          </span>
        );
      })}
    </>
  );
}

const Row = ({ who, note, children }: { who: string; note?: ReactNode; children: ReactNode }) => (
  <li className="grid grid-cols-[3.4rem_1fr] gap-x-2">
    <span className="text-[14px] leading-6 text-muted">{who}</span>
    <span>
      {children}
      {note}
    </span>
  </li>
);

/** The point of the scene in one line: does the history match what the caller heard? */
function Tally({ e, rules }: { e: Extract<Entry, { who: 'agent' }>; rules: World['rules'] }) {
  const kept = rules === 'naive' ? e.written : e.heard;
  const wrong = e.talkedOver.length > 0;
  const right = rules === 'bargeIn' && (e.cancelled || e.heard === e.words.length);
  return (
    <span className={`mt-0.5 block w-fit whitespace-nowrap rounded-md border px-2 text-[15px] leading-6 ${wrong ? 'border-[var(--bad)] text-[var(--bad)]' : right ? 'border-[var(--ok)] text-[var(--ok)]' : 'border-line text-muted'}`}>
      wrote {e.written} · heard {e.heard - e.talkedOver.length} · stored {kept}
      {wrong ? ' ✕' : right ? ' ✓' : ''}
    </span>
  );
}

/** The stored history, which is all the model knows about the call. */
function History({ w }: { w: World }) {
  return (
    <div className="mt-2 rounded-xl border border-line bg-surface/40 px-3 py-2.5 text-[16px] leading-6 [font-family:var(--font-hand)]">
      <p className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <span>History: what the model reads next</span>
        <span className="text-[13px] text-muted">
          {w.rules === 'naive' ? (
            <>
              <span className="text-[var(--bad)] underline decoration-wavy">wavy</span> = stored, but talked over
            </>
          ) : (
            <>
              <span className="line-through decoration-[var(--bad)] decoration-2">struck</span> = written, not stored
            </>
          )}
        </span>
      </p>
      <ul className={`flex flex-col gap-1.5 ${w.chatty ? 'min-h-[18rem] sm:min-h-[13rem]' : 'min-h-[8.5rem] sm:min-h-[5.5rem]'}`}>
        {w.history.map((e) =>
          e.who === 'caller' ? (
            <Row key={e.id} who="Caller">
              <span className="text-muted">{stored(e, w.rules)}</span>
            </Row>
          ) : (
            <Row
              key={e.id}
              who="Agent"
              note={<Tally e={e} rules={w.rules} />}
            >
              <AgentLine e={e} rules={w.rules} />
            </Row>
          ),
        )}
      </ul>
    </div>
  );
}

/** Draws one moment of the call. It holds no state of its own. */
export default function BargeView({ w, narrow }: { w: World; narrow: boolean }) {
  // A fragment keeps the svg a direct child of the player, which lets it shrink on a phone.
  return (
    <>
      <Tracks g={narrow ? NARROW : WIDE} w={w} />
      <History w={w} />
    </>
  );
}
