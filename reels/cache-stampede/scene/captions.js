// One caption chunk at a time, on its first spoken word, with the key term in the beat colour.
const KEY = /(Facebook|2\.5 hours|same bad value|bring down|slow\b|cache stampede|a cache(?! stampede)|answers them all|timer|zero|gone|same moment|1,000 requests|takes longer|more people miss|bigger the crowd|invalid|errors|deleted|turned the site off|everyone rebuild|token|waits|old copy|1 trip|crowd$|empty)/g;
const ACCENT = { 1: '#ff6b6d', 2: '#35d0ef', 3: '#f7ad2e', 4: '#ff8c5a', 5: '#ff6b6d', 6: '#43d18a', 7: '#ffe3a3' };
export function makeCaptions(el, lines, { springAt, clamp }) {
  const caps = lines.flatMap((l) => l.captions.map(([at, text]) => ({ at: at - 0.05, html: text.replace(KEY, `<b style="color:${ACCENT[l.beat]}">$1</b>`) })));
  const pill = document.createElement('div'); pill.className = 'pill'; el.appendChild(pill); let last = -1;
  return (t, dark) => { let i = 0; for (let j = 1; j < caps.length; j++) if (t >= caps[j].at) i = j; if (i !== last) { pill.innerHTML = caps[i].html; last = i; }
    const at = i ? caps[i].at : -1, k = springAt(t, at, 'snappy'); pill.style.opacity = (i ? clamp((t - at) / 0.12) : 1) * (1 - dark); pill.style.transform = `translateY(${((1 - k) * 34).toFixed(2)}px) scale(${(0.94 + 0.06 * k).toFixed(4)})`; };
}
