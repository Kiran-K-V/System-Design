/**
 * Build-time: pick the warm-up question for a lesson.
 * The warm-up is the first question of the lesson's first <Quiz>. Asking it before the text
 * (pretesting) makes the reader look for the answer while reading, even when the guess is wrong.
 */
import type { Question } from './questionId';

/** Text of the first `questions={[...]}` array literal in an MDX body. String-aware, like scripts/quiz-audit.py. */
function firstQuestionsLiteral(src: string): string | null {
  const m = /questions=\{\s*\[/.exec(src);
  if (!m) return null;
  const start = m.index + m[0].length - 1;
  let depth = 0;
  let quote: string | null = null;
  let esc = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === quote) quote = null;
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return src.slice(start, i + 1);
  }
  return null;
}

const isQuestion = (q: unknown): q is Question =>
  !!q &&
  typeof (q as Question).q === 'string' &&
  Array.isArray((q as Question).options) &&
  (q as Question).options.every((o) => typeof o === 'string') &&
  Number.isInteger((q as Question).answer);

export function warmupQuestion(body: string | undefined): Question | null {
  const literal = body && firstQuestionsLiteral(body);
  if (!literal) return null;
  try {
    // The literal is a plain JS array from this repo's own lesson files, evaluated once at build time.
    const list: unknown = new Function(`return ${literal};`)();
    const first = Array.isArray(list) ? list[0] : null;
    return isQuestion(first) ? first : null;
  } catch {
    return null;
  }
}
