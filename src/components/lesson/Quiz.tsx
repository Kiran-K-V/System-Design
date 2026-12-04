import { useEffect, useRef, useState } from 'react';
import QuestionCard from './QuestionCard';
import { celebrate } from '../../lib/confetti';
import type { Question } from '../../lib/questionId';

export type { Question };

export default function Quiz({ questions }: { questions: Question[] }) {
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<Record<number, boolean>>({});
  const answered = Object.keys(results).length;
  const correct = Object.values(results).filter(Boolean).length;
  const top = useRef<HTMLDivElement>(null);
  // Perfect means every answer was right.
  const perfect = answered === questions.length && correct === questions.length;
  useEffect(() => {
    if (perfect) celebrate();
  }, [perfect]);

  return (
    <div ref={top} className="not-prose my-6 space-y-5" data-pagefind-ignore>
      {questions.map((question, qi) => (
        <QuestionCard
          key={`${attempt}-${qi}`}
          question={question}
          index={qi}
          attempt={attempt}
          onResult={(ok) => setResults((r) => ({ ...r, [qi]: ok }))}
        />
      ))}
      {answered === questions.length && (
        <div role="status" className="flex items-center justify-between rounded-lg bg-surface px-4 py-3 text-sm">
          <span>
            <strong>{correct}</strong> / {questions.length} right
          </span>
          <span className="flex items-center gap-4">
            <a className="text-accent hover:underline" href={`${import.meta.env.BASE_URL.replace(/\/$/, '')}/review/`}>
              Review
            </a>
            <button
              type="button"
              className="text-accent hover:underline"
              onClick={() => {
                setResults({});
                setAttempt((a) => a + 1);
                top.current?.scrollIntoView({ block: 'start' });
              }}
            >
              Try again
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
