import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { recordActivity, recordDrill, seededOrder } from '../../lib/mastery';

type LimitKind = 'must' | 'nice';

interface Limit {
  id: string;
  kind: LimitKind;
  text: string;
}

interface Option {
  text: string;
  /** Why this option wins or loses for this requirement. Never refer to other options by letter: the order is shuffled. */
  why: string;
  /** Wrong options only: the situation where this design would be the right one. */
  rightWhen?: string;
}

interface Step {
  kind: 'pick' | 'twist' | 'ai-check';
  prompt: string;
  /** Twist only: one limit changes. */
  change?: { limitId: string; text: string; kind?: LimitKind };
  /** AI check only: a short sketch to read. */
  code?: string;
  options: Option[];
  answer: number;
  /** The limit that separates the right option from its closest rival. */
  decidingLimit: string;
}

interface Props {
  id: string;
  title: string;
  scenario: string;
  limits: Limit[];
  steps: Step[];
  /** Show the first step already solved, with its reasoning. Not recorded. */
  worked?: boolean;
}

const KIND: Record<LimitKind, { mark: string; label: string; rank: number }> = {
  must: { mark: '●', label: 'Must', rank: 0 },
  nice: { mark: '○', label: 'Nice', rank: 1 },
};

const STEP_LABEL: Record<Step['kind'], string> = { pick: 'Pick', twist: 'Twist', 'ai-check': 'AI check' };
const LETTERS = 'ABCD';

/**
 * Requirement-first drill. The reader reads limits, picks a design, and sees why every option wins
 * or loses here. Later steps change one limit (twist) or show an AI proposal to review (ai-check).
 */
export default function Decide({ id, title, scenario, limits, steps, worked = false }: Props) {
  const first = worked ? 1 : 0;
  const [attempt, setAttempt] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>(() => steps.map((s, i) => (worked && i === 0 ? s.answer : null)));
  // How many steps are on screen. A step opens only after the reader presses Next on the one before.
  const [shown, setShown] = useState(1);
  const [announce, setAnnounce] = useState('');
  const stepRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const mounted = useRef(false);

  const orders = useMemo(() => steps.map((s, i) => seededOrder(s.options.length, `${id}:${i}:${attempt}`)), [id, steps, attempt]);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (shown > 1) stepRefs.current[shown - 1]?.focus();
  }, [shown]);

  const cur = shown - 1;
  const curPicked = picks[cur] !== null;
  const done = shown === steps.length && curPicked;
  const right = (i: number) => picks[i] === steps[i].answer;
  const scored = steps.map((_, i) => i).filter((i) => i >= first);
  const nRight = scored.filter(right).length;

  // Limits as they stand at the newest visible step: each twist on screen rewrites one limit.
  const view = useMemo(() => {
    const text = new Map(limits.map((l) => [l.id, l.text]));
    const kinds = new Map(limits.map((l) => [l.id, l.kind]));
    const changed = new Set<string>();
    steps.slice(0, shown).forEach((s) => {
      if (s.kind === 'twist' && s.change) {
        text.set(s.change.limitId, s.change.text);
        if (s.change.kind) kinds.set(s.change.limitId, s.change.kind);
        changed.add(s.change.limitId);
      }
    });
    return { text, kinds, changed };
  }, [limits, steps, shown]);
  /** Text of a limit as it stood at step `si`, so an earlier step never quotes a later twist. */
  const textAt = (limitId: string, si: number) => {
    let t = limits.find((l) => l.id === limitId)?.text ?? '';
    steps.slice(0, si + 1).forEach((s) => {
      if (s.kind === 'twist' && s.change?.limitId === limitId) t = s.change.text;
    });
    return t;
  };
  const sorted = useMemo(() => [...limits].sort((a, b) => KIND[a.kind].rank - KIND[b.kind].rank), [limits]);
  // The deciding limit lights up while the reader is looking at the reveal for the newest step.
  const lit = curPicked ? steps[cur].decidingLimit : null;

  const pick = (si: number, orig: number) => {
    if (picks[si] !== null || si !== cur) return;
    const nextPicks = picks.map((p, i) => (i === si ? orig : p));
    const ok = orig === steps[si].answer;
    setPicks(nextPicks);
    recordActivity();
    // Only the first attempt counts for review. A retry right after a miss is not recall.
    if (attempt === 0 && nextPicks.every((p) => p !== null)) {
      recordDrill(id, nextPicks.every((p, i) => i < first || p === steps[i].answer));
    }
    setAnnounce(`${ok ? 'Right.' : 'Not this one.'} Deciding limit: ${textAt(steps[si].decidingLimit, si)}`);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || picks[cur] !== null) return;
    const n = Number(e.key);
    if (n >= 1 && n <= steps[cur].options.length) pick(cur, orders[cur][n - 1]);
  };

  const reset = () => {
    setPicks(steps.map((s, i) => (worked && i === 0 ? s.answer : null)));
    setShown(1);
    setAnnounce('');
    setAttempt((a) => a + 1);
  };

  return (
    <div id={id} className="not-prose my-6 scroll-mt-24 rounded-xl border border-line p-4" role="group" aria-label={`Decide: ${title}`} data-pagefind-ignore onKeyDown={onKey}>
      <p className="font-mono text-[12px] uppercase tracking-wide text-muted">Decide · {title}</p>
      <p className="mt-2 font-medium">{scenario}</p>

      <div className="mt-3 rounded-lg bg-surface p-3" aria-label="Limits">
        <p className="font-mono text-[11px] uppercase tracking-wide text-muted">Limits</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {sorted.map((l) => {
            const k = KIND[view.kinds.get(l.id) ?? l.kind];
            const isLit = lit === l.id;
            return (
              <li key={l.id} className={`flex items-baseline gap-x-2 rounded-md px-2 py-1 transition-colors ${isLit ? 'bg-accent-soft ring-1 ring-accent' : ''}`}>
                <span aria-hidden="true" className="w-3 shrink-0 text-muted">{k.mark}</span>
                <span className="w-11 shrink-0 font-mono text-[11px] uppercase text-muted">{k.label}</span>
                <span className="min-w-0 flex-1">
                  {view.text.get(l.id)}
                  {view.changed.has(l.id) && <span className="ml-2 font-mono text-[11px] uppercase text-accent">changed</span>}
                  {isLit && <span className="ml-2 font-mono text-[11px] uppercase text-accent">decided it</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-5 space-y-6">
        {steps.slice(0, shown).map((step, si) => {
          const pick_ = picks[si];
          const revealed = pick_ !== null;
          const isWorked = worked && si === 0;
          const active = si === cur;
          return (
            <div key={si}>
              <p
                ref={(el) => {
                  stepRefs.current[si] = el;
                }}
                tabIndex={-1}
                className="text-sm font-medium outline-none"
              >
                <span className="mr-2 text-muted">{si + 1}/{steps.length}</span>
                <span className="mr-2 font-mono text-[11px] uppercase text-accent">{STEP_LABEL[step.kind]}{isWorked ? ' · worked' : ''}</span>
                {step.prompt}
              </p>
              {step.code && (
                <pre className="mt-2 overflow-x-auto rounded-lg bg-surface p-3 font-mono text-[13px] leading-relaxed">{step.code}</pre>
              )}

              <ul className="mt-3 space-y-2">
                {orders[si].map((orig, pos) => {
                  const isAnswer = orig === step.answer;
                  const state = !revealed ? 'idle' : isAnswer ? 'right' : orig === pick_ ? 'wrong' : 'dim';
                  const opt = step.options[orig];
                  return (
                    <li key={orig}>
                      <button
                        type="button"
                        disabled={revealed || !active}
                        onClick={() => pick(si, orig)}
                        aria-keyshortcuts={String(pos + 1)}
                        className={`flex min-h-11 w-full items-start gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                          state === 'idle'
                            ? 'border-line enabled:hover:bg-surface disabled:opacity-60'
                            : state === 'right'
                              ? 'border-ok bg-ok/10'
                              : state === 'wrong'
                                ? 'border-bad bg-bad/10'
                                : 'border-line opacity-60'
                        }`}
                      >
                        <span className="mt-px font-mono text-[12px] text-muted" aria-hidden="true">{LETTERS[pos]}</span>
                        <span className="min-w-0 flex-1">{opt.text}</span>
                        {revealed && (
                          <span className={`shrink-0 font-semibold ${isAnswer ? 'text-ok' : orig === pick_ ? 'text-bad' : 'text-muted'}`} aria-label={isAnswer ? 'Best fit' : orig === pick_ ? 'Your pick, not the best fit' : 'Not the best fit'}>
                            {isAnswer ? '✓' : orig === pick_ ? '✗' : '–'}
                          </span>
                        )}
                      </button>
                      {revealed && (
                        <p className="mt-1.5 pl-9 text-sm leading-relaxed text-muted">
                          {opt.why}
                          {!isAnswer && opt.rightWhen && (
                            <>
                              {' '}
                              <span className="font-medium text-fg">Right when:</span> {opt.rightWhen}
                            </>
                          )}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>

              {revealed && (
                <div className="mt-3 text-sm leading-relaxed">
                  <p className="rounded-lg bg-surface px-3 py-2">
                    <span className="font-medium">Deciding limit:</span> {textAt(step.decidingLimit, si)}
                  </p>
                  {active && si < steps.length - 1 && (
                    <button
                      type="button"
                      className="mt-3 min-h-11 rounded-md border border-line px-4 py-2 font-medium hover:bg-surface"
                      onClick={() => setShown((n) => n + 1)}
                    >
                      Next: {STEP_LABEL[steps[si + 1].kind].toLowerCase()} →
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">{announce}</p>

      {done && (
        <div className="mt-5 rounded-lg bg-surface px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {nRight === scored.length ? <strong className="text-ok">Clean call.</strong> : <><strong>{nRight}</strong> of {scored.length} right.</>}
            </span>
            <button type="button" className="min-h-11 px-2 text-accent hover:underline" onClick={reset}>
              Try again
            </button>
          </div>
          <ul className="mt-2 space-y-1 text-muted">
            {steps.map((s, i) => (
              <li key={i}>
                <span className="font-mono text-[11px] uppercase">{STEP_LABEL[s.kind]}</span> · decided by: {textAt(s.decidingLimit, i)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
