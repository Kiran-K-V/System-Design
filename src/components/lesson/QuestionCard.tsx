import { useMemo, useState } from 'react';
import { canShuffle, recordActivity, seededOrder } from '../../lib/mastery';
import { questionId, type Question } from '../../lib/questionId';

interface Props {
  question: Question;
  index: number;
  /** Changes the option order on retry. */
  attempt?: number;
  onResult: (correct: boolean) => void;
}

/** One question: pick an answer. Reports right or wrong. */
export default function QuestionCard({ question, index, attempt = 0, onResult }: Props) {
  const id = questionId(question);
  const order = useMemo(
    () => (canShuffle(question.options) ? seededOrder(question.options.length, `${id}:${attempt}`) : question.options.map((_, i) => i)),
    [id, attempt, question.options],
  );
  const [choice, setChoice] = useState<number | null>(null); // original option index

  const correct = choice === question.answer;

  const answer = (orig: number) => {
    if (choice !== null) return;
    setChoice(orig);
    recordActivity();
    onResult(orig === question.answer);
  };

  return (
    <div className="rounded-xl border border-line p-4">
      <p className="font-medium">
        <span className="mr-2 text-muted">{index + 1}.</span>
        {question.q}
      </p>
      <ul className="mt-3 space-y-2">
        {order.map((orig) => {
          const isAnswer = orig === question.answer;
          const state = choice === null ? 'idle' : isAnswer ? 'right' : orig === choice ? 'wrong' : 'dim';
          return (
            <li key={orig}>
              <button
                type="button"
                disabled={choice !== null}
                onClick={() => answer(orig)}
                className={`min-h-11 w-full rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                  state === 'idle'
                    ? 'border-line hover:bg-surface'
                    : state === 'right'
                      ? 'border-ok bg-ok/10'
                      : state === 'wrong'
                        ? 'border-bad bg-bad/10'
                        : 'border-line opacity-50'
                }`}
              >
                {question.options[orig]}
              </button>
            </li>
          );
        })}
      </ul>
      {choice !== null && (
        <div className="mt-3 text-sm leading-relaxed text-muted">
          <p>
            <span className={correct ? 'font-semibold text-ok' : 'font-semibold text-bad'}>{correct ? 'Correct. ' : 'Not quite. '}</span>
            {question.explain}
          </p>
        </div>
      )}
    </div>
  );
}
