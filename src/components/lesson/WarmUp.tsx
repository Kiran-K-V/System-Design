import { useEffect, useMemo, useState } from 'react';
import { canShuffle, seededOrder } from '../../lib/mastery';
import { questionId, type Question } from '../../lib/questionId';

const KEY = 'sd-warmup';
/** Stored per lesson: the option index picked, or SKIPPED. */
const SKIPPED = -1;

const readAll = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};
const store = (lessonId: string, value: number) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [lessonId]: value }));
  } catch {}
};

/**
 * One question before the lesson text (pretesting). The guess is not scored and does not count toward review.
 * It shows the right option but not the reason: the lesson gives the reason, and the end-of-lesson quiz asks again.
 */
export default function WarmUp({ lessonId, question }: { lessonId: string; question: Question }) {
  const id = questionId(question);
  const order = useMemo(
    () => (canShuffle(question.options) ? seededOrder(question.options.length, `${id}:warmup`) : question.options.map((_, i) => i)),
    [id, question.options],
  );
  const [choice, setChoice] = useState<number | null>(null);
  // A warm-up already answered or skipped on an earlier visit stays out of the way.
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const prev = readAll()[lessonId];
    if (prev !== undefined && choice === null) setGone(true);
  }, [lessonId]);

  if (gone) return null;

  const pick = (orig: number) => {
    if (choice !== null) return;
    setChoice(orig);
    store(lessonId, orig);
  };
  const skip = () => {
    store(lessonId, SKIPPED);
    setGone(true);
  };
  const right = choice === question.answer;

  return (
    <section className="warmup not-prose" aria-labelledby="warmup-title" data-pagefind-ignore>
      <div className="flex items-baseline justify-between gap-3">
        <p id="warmup-title" className="warmup-kicker">
          Warm-up · guess before you read
        </p>
        {choice === null && (
          <button type="button" onClick={skip} className="text-[12px] text-muted hover:text-fg">
            Skip
          </button>
        )}
      </div>
      <p className="mt-2 font-medium leading-snug">{question.q}</p>
      <ul className="mt-3 space-y-2">
        {order.map((orig) => {
          const state = choice === null ? 'idle' : orig === question.answer ? 'right' : orig === choice ? 'wrong' : 'dim';
          return (
            <li key={orig}>
              <button
                type="button"
                disabled={choice !== null}
                onClick={() => pick(orig)}
                className={`min-h-11 w-full rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                  state === 'idle'
                    ? 'border-line bg-bg hover:border-fg/30'
                    : state === 'right'
                      ? 'border-ok bg-ok/10'
                      : state === 'wrong'
                        ? 'border-bad bg-bad/10'
                        : 'border-line bg-bg opacity-50'
                }`}
              >
                {question.options[orig]}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[13px] leading-relaxed text-muted" role="status">
        {choice === null ? (
          'No score. A wrong guess is fine: this lesson answers it.'
        ) : (
          <>
            <span className={right ? 'font-semibold text-ok' : 'font-semibold text-bad'}>{right ? 'Good guess. ' : 'Not this time. '}</span>
            Read on to find out why. The question comes back in Check yourself at the end.
          </>
        )}
      </p>
    </section>
  );
}
