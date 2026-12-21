"""Report quiz answers that give themselves away.

Usage: python3 scripts/quiz-audit.py [--strict]

Checks every Quiz question in src/content/lessons/**/*.mdx:
- the correct option is the single longest option (a test-taker can guess it), and
- the correct option index is skewed (answers should spread across positions).

--strict exits 1 when any question is flagged, so it can gate a build later.

Also checks every <Decide> block (design/DECISION_FIRST.md). Structure errors always exit 1:
- id, title and scenario exist, and the id is unique across the site
- 3 to 5 limits with unique ids and at least one "must"
- the first step is a "pick"; every step has 3 or 4 options and an answer in range
- every option has "why"; every wrong option has "rightWhen"
- decidingLimit names a real limit; a twist has "change" naming a real limit; an ai-check has "code"
Answer leaks (the right option is the longest) are listed, and fail only with --strict.
"""
import glob
import json
import re
import statistics
import sys
from collections import Counter

LESSONS = 'src/content/lessons/**/*.mdx'
QUESTION_START = re.compile(r"\{\s*(?:id:\s*'[^']*',\s*)?q:\s*'((?:[^'\\]|\\.)*)'")
OPTIONS = re.compile(r"options:\s*\[(.*?)\],\s*answer:\s*(\d+)", re.S)
STRING = re.compile(r"'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"")


def quiz_bodies(src):
    """Yield the text of each questions={[...]} literal."""
    for m in re.finditer(r'questions=\{\s*\[', src):
        start = m.end() - 1
        depth, quote, esc = 0, None, False
        for i in range(start, len(src)):
            c = src[i]
            if quote:
                if esc:
                    esc = False
                elif c == '\\':
                    esc = True
                elif c == quote:
                    quote = None
            elif c in "'\"`":
                quote = c
            elif c == '[':
                depth += 1
            elif c == ']':
                depth -= 1
                if depth == 0:
                    yield src[start:i + 1]
                    break


def questions(path):
    for body in quiz_bodies(open(path, encoding='utf-8').read()):
        starts = list(QUESTION_START.finditer(body))
        for k, qm in enumerate(starts):
            end = starts[k + 1].start() if k + 1 < len(starts) else len(body)
            seg = body[qm.start():end]
            om = OPTIONS.search(seg)
            if not om:
                continue
            opts = [a or b for a, b in STRING.findall(om.group(1))]
            yield qm.group(1), opts, int(om.group(2))


def js_to_json(text):
    """Turn a JS object/array literal (single quotes, bare keys, trailing commas, template strings) into JSON."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c in "'\"`":
            j, buf = i + 1, []
            while j < n and text[j] != c:
                if text[j] == '\\' and j + 1 < n:
                    j += 1
                    buf.append({'n': '\n', 't': '\t'}.get(text[j], text[j]))
                else:
                    buf.append(text[j])
                j += 1
            out.append(json.dumps(''.join(buf)))
            i = j + 1
        elif c.isalpha() or c in '_$':
            j = i
            while j < n and (text[j].isalnum() or text[j] in '_$'):
                j += 1
            word = text[i:j]
            k = j
            while k < n and text[k].isspace():
                k += 1
            prev = next((t for t in reversed(out) if t.strip()), '')
            if k < n and text[k] == ':' and prev in ('{', ','):
                out.append(json.dumps(word))
            else:
                out.append(word)
            i = j
        else:
            out.append(c)
            i += 1
    flat = ''.join(out)
    return re.sub(r',(\s*[\]}])', r'\1', flat)


def literal_after(block, name):
    """The {[...]} or {...} literal after `name=` in a JSX block, as parsed JSON, or None."""
    m = re.search(r'\b' + name + r'=\{', block)
    if not m:
        return None
    start = m.end()
    depth, quote, esc = 1, None, False
    for i in range(start, len(block)):
        c = block[i]
        if quote:
            if esc:
                esc = False
            elif c == '\\':
                esc = True
            elif c == quote:
                quote = None
        elif c in "'\"`":
            quote = c
        elif c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return json.loads(js_to_json(block[start:i]))
    return None


def decide_blocks(src):
    """Yield the text of each <Decide ... /> block. A block closes with a line that is only '/>'."""
    for m in re.finditer(r'^<Decide\b.*?^/>', src, re.S | re.M):
        yield m.group(0)


def check_decide(path, block, seen_ids):
    """Return (errors, leaks) for one Decide block."""
    errors, leaks = [], []
    attr = lambda n: (re.search(r'\b' + n + r'="([^"]*)"', block) or [None, None])[1]
    bid = attr('id')
    where = f'{path.split("lessons/")[-1][:-4]} [{bid}]'
    for a in ('id', 'title', 'scenario'):
        if not attr(a):
            errors.append(f'{where}: missing {a}')
    if bid in seen_ids:
        errors.append(f'{where}: duplicate id')
    seen_ids.add(bid)
    try:
        limits, steps = literal_after(block, 'limits'), literal_after(block, 'steps')
    except json.JSONDecodeError as e:
        return [f'{where}: cannot parse limits/steps ({e})'], leaks
    if not isinstance(limits, list) or not isinstance(steps, list):
        return errors + [f'{where}: limits and steps must be arrays'], leaks
    ids = [l.get('id') for l in limits]
    if not 3 <= len(limits) <= 5:
        errors.append(f'{where}: needs 3 to 5 limits, has {len(limits)}')
    if len(set(ids)) != len(ids):
        errors.append(f'{where}: duplicate limit ids')
    if not any(l.get('kind') == 'must' for l in limits):
        errors.append(f'{where}: needs at least one must limit')
    for l in limits:
        if l.get('kind') not in ('must', 'nice') or not l.get('text'):
            errors.append(f'{where}: bad limit {l.get("id")}')
    if not steps or steps[0].get('kind') != 'pick':
        errors.append(f'{where}: first step must be a pick')
    for si, st in enumerate(steps, 1):
        tag = f'{where} step {si}'
        kind, opts, ans = st.get('kind'), st.get('options', []), st.get('answer')
        if kind not in ('pick', 'twist', 'ai-check'):
            errors.append(f'{tag}: bad kind {kind!r}')
        if not st.get('prompt'):
            errors.append(f'{tag}: missing prompt')
        if not 3 <= len(opts) <= 4:
            errors.append(f'{tag}: needs 3 or 4 options, has {len(opts)}')
        if not isinstance(ans, int) or not 0 <= ans < len(opts):
            errors.append(f'{tag}: answer out of range')
            continue
        for oi, o in enumerate(opts):
            if not o.get('text') or not o.get('why'):
                errors.append(f'{tag}: option {oi} needs text and why')
            if oi != ans and not o.get('rightWhen'):
                errors.append(f'{tag}: wrong option {oi} needs rightWhen')
        if st.get('decidingLimit') not in ids:
            errors.append(f'{tag}: decidingLimit {st.get("decidingLimit")!r} is not a limit id')
        if kind == 'twist' and (st.get('change') or {}).get('limitId') not in ids:
            errors.append(f'{tag}: twist needs change.limitId naming a limit')
        elif kind == 'twist':
            orig = next((l for l in limits if l.get('id') == st['change']['limitId']), {})
            if orig.get('kind') == 'nice' and st['change'].get('kind') != 'must':
                errors.append(f'{tag}: twist changes a nice limit; set change.kind to "must" so it reads as a requirement')
        if kind == 'ai-check' and not st.get('code'):
            errors.append(f'{tag}: ai-check needs code')
        lens = [len(o.get('text', '')) for o in opts]
        others = [l for i, l in enumerate(lens) if i != ans]
        if others and lens[ans] > max(others):
            leaks.append(f'{tag}: right option is the longest')
    return errors, leaks


def audit_decide():
    errors, leaks, count, seen = [], [], 0, set()
    for path in sorted(glob.glob(LESSONS, recursive=True)):
        for block in decide_blocks(open(path, encoding='utf-8').read()):
            count += 1
            e, l = check_decide(path, block, seen)
            errors += e
            leaks += l
    print(f'decide blocks: {count}')
    for line in errors:
        print(f'  ERROR {line}')
    for line in leaks:
        print(f'  leak  {line}')
    return errors, leaks


INTERACTIVE = ('Quiz', 'Diagnose', 'Decide')


def audit_hydration():
    """Interactive widgets without a client: directive render as dead HTML."""
    errors = []
    for path in sorted(glob.glob(LESSONS, recursive=True)):
        text = open(path, encoding='utf-8').read()
        for m in re.finditer(r'^<(' + '|'.join(INTERACTIVE) + r')\b', text, re.M):
            end = text.find('/>', m.end())
            if 'client:' not in text[m.end():end]:
                line = text.count('\n', 0, m.start()) + 1
                errors.append(f'{path}:{line}: <{m.group(1)}> has no client: directive, so it is not clickable')
    for line in errors:
        print(f'  ERROR {line}')
    return errors


def main():
    rows = []
    for path in sorted(glob.glob(LESSONS, recursive=True)):
        lesson = path.split('/')[-2] + '/' + path.split('/')[-1][:-4]
        for text, opts, ans in questions(path):
            lens = [len(o) for o in opts]
            others = [l for i, l in enumerate(lens) if i != ans]
            flags = []
            if lens[ans] == max(lens) and lens[ans] > max(others):
                flags.append('longest')
            if lens[ans] > statistics.mean(others) * 1.5:
                flags.append('much-longer')
            rows.append((lesson, text, ans, flags))

    total = len(rows)
    flagged = [r for r in rows if r[3]]
    print(f'questions: {total}')
    print(f'flagged (correct option stands out by length): {len(flagged)} ({100 * len(flagged) / total:.0f}%)')
    pos = Counter(r[2] for r in rows)
    print('correct-option position counts:', {k: pos.get(k, 0) for k in range(4)})
    print('\nflagged questions:')
    for lesson, text, ans, flags in flagged:
        print(f'  {lesson} [{",".join(flags)}] {text[:72]}')
    print()
    d_errors, d_leaks = audit_decide()
    d_errors += audit_hydration()
    if d_errors or ('--strict' in sys.argv and (flagged or d_leaks)):
        sys.exit(1)


if __name__ == '__main__':
    main()
