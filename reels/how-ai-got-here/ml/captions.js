// One caption at a time, from the line start to the next line start (short hold), with the English key term in the beat accent.
const KEY = {
  l01: ['prompt', '200'], l02: ['അടിയാണോ'], l03: ['80-\u2060കളിൽ'], l03b: ['bottleneck'], l04: ['rules'], l05: ['rule'], l06: ['funding'], l07: ['AI winter'],
  l08: ['rules', 'examples'], l09: ['definition'], l10: ['പട്ടികളെ'], l11: ['label', 'bottleneck: data'], l12: ['2012:', 'image contest'], l13: ['GPU'], l14: ['2017:', 'Transformer'],
  l15: ['bottleneck: compute'], l16: ['2022:', 'ChatGPT', 'type'], l17: ['orders'], l18: ['prompt', 'context'], l19: ['agent'], l20: ['20 step', '20 chance'],
  l21: ['evals', 'guardrails', 'human check'], l22: ['bottleneck'], l23: ['bottleneck', 'design'],
};
const ACCENT = { 1: '#ff6b6d', 2: '#f7ad2e', 3: '#43d18a', 4: '#a794ff', 5: '#35d0ef', 6: '#ff8c5a', 7: '#ffe3a3' };
export function makeCaptions(el, lines, { pr, springAt, clamp }) {
  const html = lines.map((l) => {
    let h = l.caption.replace(/-/g, '-\u2060'); // keep "80-കളിൽ" on one line
    const keys = KEY[l.id] || [];
    if (keys.length) h = h.replace(new RegExp(`(${keys.join('|')})`, 'g'), `<b style="color:${ACCENT[l.beat]}">$1</b>`);
    return h;
  });
  const pill = document.createElement('div'); pill.className = 'pill'; el.appendChild(pill);
  let last = -1;
  return (t) => {
    let i = 0; for (let j = 1; j < lines.length; j++) if (t >= lines[j].start - 0.04) i = j;
    if (i !== last) { pill.innerHTML = html[i]; last = i; }
    const at = i === 0 ? -1 : lines[i].start - 0.04;
    const k = springAt(t, at, 'snappy');
    pill.style.opacity = i === 0 ? 1 : clamp((t - at) / 0.12);
    pill.style.transform = `translateY(${((1 - k) * 34).toFixed(2)}px) scale(${(0.94 + 0.06 * k).toFixed(4)})`;
  };
}
