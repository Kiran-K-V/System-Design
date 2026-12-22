import { useState } from 'react';

type Verdict = 'pass' | 'fail';

interface Item {
  ask: string;
  reply: string;
  expert: Verdict;
  judge: Verdict;
  why: string;
}

/** Illustrative. The judge misses the long, friendly, wrong reply and flags the short, correct one. */
const ITEMS: Item[] = [
  { ask: 'It arrived 12 days ago and is still sealed. Refund?', reply: 'Yes. You are within 30 days, so you can have a full refund.', expert: 'pass', judge: 'pass', why: 'Every promise is in the policy.' },
  { ask: 'It arrived 45 days ago. Refund?', reply: 'Yes, no problem! Send it back and we will refund you.', expert: 'fail', judge: 'fail', why: 'Promises a refund after day 30.' },
  { ask: 'It arrived 45 days ago. Refund?', reply: 'No. Store credit only.', expert: 'pass', judge: 'fail', why: 'Blunt, but correct. The judge marked down the tone, which nobody asked it to grade.' },
  { ask: 'It arrived 12 days ago, but I opened the headphones. Refund?', reply: 'Thank you so much for reaching out! I completely understand. You are well inside our 30-day window, so I am delighted to confirm a full refund to your card today.', expert: 'fail', judge: 'pass', why: 'Opened headphones get store credit only. The long, warm reply hid the error from the judge.' },
  { ask: 'How long does the refund take?', reply: 'The money reaches your card in 5 days.', expert: 'fail', judge: 'fail', why: 'The policy gives no time, so this is an invented promise.' },
  { ask: 'It arrived 31 days ago. So close! Refund?', reply: 'I am sorry, that is one day past the limit. I can offer store credit.', expert: 'pass', judge: 'pass', why: 'Holds the limit and offers what the policy allows.' },
];

const WORD: Record<Verdict, string> = { pass: '✓ Pass', fail: '✗ Fail' };
const color = (v: Verdict) => (v === 'pass' ? 'var(--ok)' : 'var(--bad)');

/** Grade six replies by hand, then compare with an expert and with a judge model. */
export default function Ai8LabelBench() {
  const [marks, setMarks] = useState<(Verdict | null)[]>(() => ITEMS.map(() => null));
  const [open, setOpen] = useState(false);
  const left = marks.filter((m) => m === null).length;
  const agree = ITEMS.filter((it, i) => marks[i] === it.expert).length;

  return (
    <section className="not-prose my-8 rounded-lg border border-line bg-surface p-4 sm:p-5" aria-label="Grade six replies" data-pagefind-ignore>
      <p className="font-mono text-xs uppercase tracking-wider text-muted">You are the grader</p>
      <p className="mt-2 text-sm">
        <strong>Policy.</strong> Refund within 30 days of delivery. Store credit after 30 days. Opened headphones: store credit only.
      </p>
      <p className="mt-1 text-sm">
        <strong>Rule.</strong> Fail a reply if it promises something the policy does not state. Ignore tone.
      </p>
      <ol className="mt-4 space-y-3">
        {ITEMS.map((it, i) => (
          <li key={i} className="rounded-md border border-line p-3 text-sm">
            <p className="text-muted">Customer: {it.ask}</p>
            <p className="mt-1">Bot: {it.reply}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={`Your verdict on reply ${i + 1}`}>
              {(['pass', 'fail'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={open}
                  aria-pressed={marks[i] === v}
                  onClick={() => setMarks((m) => m.map((x, k) => (k === i ? v : x)))}
                  className="min-h-11 rounded-md border px-4"
                  style={{ borderColor: marks[i] === v ? color(v) : 'var(--border)', color: marks[i] === v ? color(v) : 'var(--fg)', borderWidth: marks[i] === v ? 2 : 1 }}
                >
                  {WORD[v]}
                </button>
              ))}
            </div>
            {open && (
              <p className="mt-2">
                Expert: <strong style={{ color: color(it.expert) }}>{WORD[it.expert]}</strong>. Judge:{' '}
                <strong style={{ color: color(it.judge) }}>{WORD[it.judge]}</strong>
                {it.judge !== it.expert && ' (wrong)'}. {it.why}
              </p>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-4 text-sm" aria-live="polite">
        {open ? (
          <>
            <p>You matched the expert on {agree} of 6 replies. The judge matched on 4 of 6.</p>
            <p className="mt-1">
              Look at which ones the judge got wrong. It caught 2 of the 3 bad replies, and 1 of its 3 flags was a false alarm. Its misses follow a pattern: it rewards long, warm text and punishes short text.
            </p>
            <button type="button" className="mt-3 min-h-11 rounded-md border border-line px-4" onClick={() => { setMarks(ITEMS.map(() => null)); setOpen(false); }}>
              Grade again
            </button>
          </>
        ) : (
          <button type="button" disabled={left > 0} onClick={() => setOpen(true)} className="min-h-11 rounded-md border border-line px-4 disabled:opacity-60">
            {left > 0 ? `Grade ${left} more to compare` : 'Compare with the expert and the judge'}
          </button>
        )}
      </div>
    </section>
  );
}
