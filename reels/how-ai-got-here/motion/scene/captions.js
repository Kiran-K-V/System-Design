// One caption chunk at a time, on its first spoken word, with the key term in the beat accent.
const KEY = /(200 lines|fight|1980s|bottleneck: data|bottleneck became compute|bottleneck|as rules|New rule\.|funding collapsed|AI winter|examples|definition|label every picture|neural network|GPUs|Transformer|every other word|ChatGPT|today's orders|context|agents|20 steps|20 chances|evals|guardrails|human check|design work)/g;
const ACCENT = { 1: '#ff6b6d', 2: '#f7ad2e', 3: '#43d18a', 4: '#a794ff', 5: '#35d0ef', 6: '#ff8c5a', 7: '#ffe3a3' };
export function makeCaptions(el, lines, { pr, springAt, clamp }) {
  const caps = lines.flatMap((l) => l.captions.map(([at, text]) => ({ at: at - 0.05, html: text.replace(KEY, `<b style="color:${ACCENT[l.beat]}">$1</b>`) })));
  const pill = document.createElement('div'); pill.className = 'pill'; el.appendChild(pill);
  let last = -1;
  return (t) => {
    let i = 0; for (let j = 1; j < caps.length; j++) if (t >= caps[j].at) i = j;
    if (i !== last) { pill.innerHTML = caps[i].html; last = i; }
    const at = i === 0 ? -1 : caps[i].at;
    const k = springAt(t, at, 'snappy');
    pill.style.opacity = i === 0 ? 1 : clamp((t - at) / 0.12);
    pill.style.transform = `translateY(${((1 - k) * 34).toFixed(2)}px) scale(${(0.94 + 0.06 * k).toFixed(4)})`;
  };
}
