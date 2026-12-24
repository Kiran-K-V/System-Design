# Writing the next lessons: handoff for agents

Read this file first. It is the whole context you need. Then read the files it names.

Site: **Uptime** (brand constant `SITE` in `src/layouts/Layout.astro`). Subject: System Design, taught from first principles, for interview prep at mid to staff level. Stack: Astro 7, MDX, React islands, Motion, Tailwind 4, rough.js. Write "System Design" in Title Case in titles and UI labels. Plain prose may say "system design".

## 1. Status

| Module | State |
|---|---|
| All modules 0 to 12 | Done. 97 lessons. |
| Module 11 India additions (2026-10-24) | Done. `upi-payments`, `irctc-tatkal`, `hotstar-live-streaming`, `food-delivery-dispatch`. Existing case studies got Indian examples and rupee amounts. New direction: **Indian reader first**; prefer Indian examples (UPI, IRCTC, IPL, Swiggy-style) and rupees in new text. Never state a company claim without a fetched source. |
| `13-building-with-ai` (2026-12-02) | Done. 7 lessons, shown as Module 17 (array position). Plan `design/M13_BUILDING_WITH_AI.md`, fact sheets and writer brief in `design/research/m13-ai/`. |
| `14-data-patterns`, `15-services`, `16-security`, `17-shipping` (2026-12-02) | Done. 15 lessons, placed after `10-advanced` and shown as Modules 11 to 14 (array position; slugs keep 14 to 17 so ids stay stable). Track parts "Data and services" and "Running systems". Plan `design/BACKEND_EXPANSION.md`. Component prefixes `Data*`, `Svc*`, `Sec*`, `Ship*`. In text, refer to these lessons by linked title, never by number. |

Module 6 to 8 reusable components: `AsyncQueueViz`, `AsyncPartitionViz` (queue and consumer-group visuals), `Rel*` (retry, breaker, token bucket, trace waterfall), `TechParts`. Prefix new components per module to avoid collisions between parallel writers. Lessons in Modules 6 to 8 link back with `/learn/<id>/` markdown links; never link forward to an unwritten lesson (write "lesson 9.5" as plain text).

`src/lib/syllabus.ts` is the single source of truth for lesson ids, titles, and order. Do not rename, add, or reorder lessons without the orchestrator's approval.

## 2. Read these first (they are the house standard)

- `design/DIAGRAMS.md`: the diagram rules. Mandatory.
- `src/components/anim/sketch.tsx`: hand-drawn primitives (`SketchSvg`, `SketchBox`, `SketchEllipse`, `SketchCylinder`, `SketchArrow`, `HandText`, `Badge`, `TEXT_SIZES`, `STROKE`, `seedOf`). The primitives enforce size and stroke rules.
- `src/components/anim/{AnimFrame,FlowDiagram,SequenceDiagram}.tsx`: step player and diagram kits.
- Two finished lessons as templates: `src/content/lessons/04-data/consensus.mdx` (deep concept) and `src/content/lessons/02-networking/load-balancing.mdx` (shows `Diagnose`). Open their components in `src/components/anim/lessons/`.
- `src/content/lessons/00-orientation/design-method.mdx`: the six-step method every case study follows.
- Lesson components in `src/components/lesson/`: `Callout.astro`, `Quiz.tsx`, `Diagnose.tsx`, `Ballpark.tsx`, `Table.astro`.

## 3. Lesson file contract

Path: `src/content/lessons/<module-slug>/<lesson-slug>.mdx`.

Frontmatter, exactly two keys:
```
---
summary: 'One sentence. Single-quote it. A double quote or colon at the start breaks the build for everyone.'
requires: ['04-data/replication']
---
```
`requires` lists 1 to 3 real prerequisites, only **earlier** lessons in the syllabus. The build fails otherwise.

Imports use relative paths: `../../../components/lesson/Callout.astro`, `../../../components/lesson/Quiz.tsx`, `../../../components/anim/lessons/<Name>.tsx`. Use `client:visible` on every React component that has state.

### Sections (h2), in this order. Names may vary.
1. **The problem.** A concrete pain, told as a short story.
2. **Naive solution** and where it fails. Animate the failure when you can.
3. **The mechanism.** Build the real solution step by step from earlier lessons.
4. **Scale feel (optional).** One or two order-of-magnitude anchors in words, only when they change the design. No arithmetic. Link lesson 1.5.
5. **Trade-offs.** A table: gain, pay, when to choose.
5b. **Make the call (pilot, 2026-12-04).** One `Decide` block right after the Trade-offs table, under an h2 "Make the call" and one plain sentence: "Use the table on a real requirement. Read the limits first. Then pick." Rules in the "Decide blocks" section below. Done: `04-data/sql-vs-nosql`, `06-async/queues`, `ai/a6-agents/workflows-vs-agents`.
6. **Interview lens.** `<Callout type="tip">` and `<Callout type="mistake">`. Optional `<Callout type="deep" title="...">`. These are the only three callout types.
6b. **Real incident (optional, pilot).** `IncidentCard.astro` tells one public outage that this lesson's idea would have prevented. Props: `org`, `date`, `title`, `cost`, `missing`, `source`, `sourceLabel`; the body is a short numbered story. Add a one-line hook in "The problem" that links to `#incident`, and add the postmortem to Further reading. Use only a primary postmortem, check every quote against the raw page, and mark your own conclusions "Our reading". Done: replication (GitLab 2017), invalidation-stampede (Facebook 2010), timeouts-retries (AWS 2021), failure-modes (S3 2017), consensus (GitHub 2018), ids-and-time (Cloudflare leap second 2017), postgresql (Sentry 2015), dns (AWS DynamoDB 2025), deploy-strategies (CrowdStrike 2024), feature-flags (Knight Capital 2012), config-changes (Facebook October 2021). Capital One 2019 is not usable: its primary sources (DOJ indictment, OCC order) do not name SSRF. Use each incident in one lesson only.
7. **Check yourself.** `Quiz` (3 to 5 questions). Add one `Diagnose` (a short incident puzzle) where it fits. `Ballpark` only in number lessons (see Numbers policy).
8. **Further reading.** 2 to 4 links you fetched yourself and confirmed load.

Length: set by the number of ideas, not a word limit. A lesson with about 10 ideas needs about 3,000 words. If a lesson needs much more than 4,000 words, split it into two lessons.

### Writing style
- Plain, direct English. One idea per sentence. Short sentences. Active voice. No filler, no hype.
- **No level tags in lesson text.** Never write `[junior]`, `[mid]`, `[senior]` or `[staff]` after a term. Those tags belong to the maintainer's chat vocabulary rule, not to the site. Define a new term in one plain sentence at first use, with no tag.
- **Audience: the reader can code and has shipped a web service, but knows nothing about networks, databases, or infrastructure.** Never write for someone who already knows the topic. A term that feels obvious to you is the term that loses the reader.
- **Teach every term inside the text, before you use it, at the moment the reader needs it.** Never put a glossary or word list at the top of a lesson. Do not assume a reader has met a term in another lesson unless that lesson taught it. When you are unsure, define it again in one clause.
- **Kid test (2026-11-06).** Write as if teaching a curious 12-year-old who can read but has never heard the term. Before you keep a sentence, ask: would that child follow it? If not, say the idea in everyday words first, then give the technical name: "A tokenizer cuts text into small pieces. Engineers call those pieces tokens." Never show a name, acronym or number before saying what it is.
- **Acronyms and names.** At first use in every lesson, spell out the acronym and say what it means in plain words, even if an earlier lesson did. This includes hardware (say "an H100, a chip made for AI work"), and formats (say "FP8, a way to store a number in 8 bits"). Model names (Llama 3, GPT-4o, Sonnet 5.5) may stay as they are, with no explanation (decided 2026-12-07).
- **No research trivia in the text.** Do not put paper statistics, benchmark names, dataset names or score gains in lesson text (BLEU, WMT15, MMLU, MTEB and similar). If the idea needs a number, say what it measures in plain words ("a standard test of translation quality"). Names and scores go in "Further reading".
- **Give every idea four parts:** what it is, an everyday picture (an analogy), why it exists, and one concrete example. Three short sentences is too little for an idea.
- A question-first structure is allowed but not required. Use whatever form teaches each idea best: a story, a worked example, a before and after, a table, a step-by-step walk. Use plain descriptive headings, not a chain of question headings.
- **Specs and RFC numbers go only in "Further reading"**, with one line that says the reader does not need them. Never put them in lesson text, tables, quiz text, or diagram captions.
- **Diagrams follow the same rule.** Every acronym or term in a diagram label or caption must be explained in the lesson text before the diagram appears. Place the diagram after the section that defines its terms.
- Reference lesson for this style: `src/content/lessons/02-networking/ip-tcp-udp.mdx`.
- Teach why, then how. Show a failing naive design before the fix.
- **Numbers policy (2026-10-20).** Teach concepts, not arithmetic. Numbers bore readers and do not stick. Only these number lessons may have calculation drills (`Ballpark`), arithmetic quiz questions, or worked math: `01-one-machine/estimation`, `01-one-machine/throughput-vs-latency`, `ai/a2-inference-cost/gpu-memory-math` (now includes the KV cache), `ai/a2-inference-cost/self-host-vs-api`, `ai/a3-llm-apis/cost-metering`, `ai/a4-context/context-budgeting`. Everywhere else: no step-by-step arithmetic in prose, no `Ballpark`, no quiz that asks the reader to compute. A single order-of-magnitude anchor is fine when it explains a design choice ("a disk read is about 1,000 times slower than RAM, so we cache"). Mark it with `~` and source it.
- Original text. Hello Interview and other sites are for checking topic coverage only. Never copy their sentences, structure, or diagrams.
- Cite only what you read. If a claim has no source, say it without a number or leave it out. Never invent numbers.
- **The reader never sees your research process (2026-12-02).** Lesson text states facts, labelled readings, or advice. It never says what the author did or failed to do: no "I could not load", "we did not check", "the page did not load for me", "we fetched", "we looked for", "I did not confirm", "this is our rule, not a quoted fact". A learner reads that as the site not knowing its subject. If a source did not load or a claim is not verified, either (a) check it another way, (b) drop the claim silently, or (c) give the reader an action ("Check your provider's docs for the current limit"). Put "could not verify" notes in your report to the orchestrator, never in the lesson. Before you hedge, try to verify: most hedges cover a fact that one more fetch would settle.
- **System-design stance (2026-12-04).** A lesson teaches architecture, not library use. Speak about components, seams, data flow, failure modes and trade-offs, as Fanout.sh and Hello Interview do. Never address the reader as the author of a library or class: no "your code implements", "your decisions", "the contract your code implements". Name the component instead: "the agent runtime runs the tool", not "your code runs the tool". Describe an interface as a seam between two parts of the system, and say what can change behind it. A code sketch illustrates a design. It is not an order to write that code. Vendor docs and READMEs often speak to implementers: translate them into design terms. Before you finish, run `grep -n -i -E "your code|your decision|you implement|your backend" <lesson>` and rewrite each hit that is not about a named component.

### Quiz rules (a script reads them)
- `scripts/quiz-audit.py` reads every `questions={[...]}` from the raw MDX as text. So each quiz must be a **plain literal**: no imports, variables, template-literal expressions, or function calls inside it.
- Question text must be **unique across all lessons**. A duplicate fails the build ("Duplicate question id"). You may set a stable `id: 'slug'` on a question.
- Shape: `{ q, options: string[], answer: index, explain }`. Test understanding (predict, explain, choose). No compute questions outside number lessons. `explain` says why the right answer is right and why a tempting wrong one is wrong.
- Spread the correct `answer` index across questions (positions 0 to 3 about equally). Make the right option no longer than the others: the correct option must not be the single longest, and must not be more than 1.5 times the average wrong option. Run `python3 scripts/quiz-audit.py` before you report; `--strict` exits 1 on any flag.
- `Diagnose` needs a unique `id`. `Ballpark` takes `answer` and `within` (factor tolerance; use 1.1 to 1.3 for small exact integers).

## 4. Visual contract

Every lesson has at least **one step-through animation** (`AnimFrame` with `steps: {caption}[]`, rendering a pure function of the step index). A second visual is optional: add one only if it passes the test below. Static infographics are React components with no hooks and no client directive.

**Value test. Every animation or widget must pass it, or it is not built.** Ask: what does the reader see that one sentence cannot say? It must show a mechanism, a sequence in time, a data flow, a state change, or a failure. Then it earns its place.

Do NOT build these (a past cleanup removed 195 of them):
- A slider, dropdown or toggle whose only effect is that one number changes another number ("double X, Y doubles"; "raise the load, cost goes up").
- A calculator, planner, cost estimator or break-even tool. Put the formula and one worked example in prose.
- Bar charts or tables that restate numbers already in the text.
- A stepper of boxes that only shows arithmetic or a formula.
- A "simulator" with made-up numbers where the lesson is one sentence.

A slider is fine only when moving it changes a picture of a mechanism (items move, a queue fills, a ring rebalances), and the idea is not obvious from text. Prose must never tell the reader to "move the slider" to learn a fact. If unsure, cut it. Fewer visuals that teach beat many that decorate.

- Follow `design/DIAGRAMS.md`. Use `TEXT_SIZES` tokens, `STROKE`, tone colors that mean state (`accent` active, `ok`, `bad`, `warn`, `muted`), one active element per step. Hatch only on number badges.
- Build with the primitives and kits. Do not draw raw SVG shapes or text when a primitive exists.
- viewBox about 720 wide so text stays at least 13px on screen. Phones scroll diagrams sideways (global rule), so do not shrink fonts to fit.
- Use CSS variables only (`var(--accent)`, `--ok`, `--bad`, `--warn`, `--muted`, `--fg`, `--bg`, `--surface`, `--border`, `--node`) so dark mode works.
- Step captions explain what just happened and why, in plain English. One idea per step. No autoplay.
- **Server-side render safety:** no `Math.random()`, `Date.now()`, or `window` or `localStorage` reads during render (hydration mismatch). Randomness and storage go in effects or handlers. Use `seedOf('key')` for sketch seeds.
- Interactive logic that passes the value test gets its logic in a separate `.ts` file and a quick node test of the numbers. State the model's assumptions in the lesson.
- New components go in `src/components/anim/lessons/<UniqueName>.tsx`. Run `ls` first. Reuse and compose. Do not copy near-duplicates.

## 5. Process and model routing

The orchestrator (main session) owns design decisions, integration, and final review. Workers do narrow jobs.

1. **Research (Haiku 5.5, `model: "haiku"`).** One agent per 3 to 5 lessons. Output one fact sheet per lesson at `<scratch>/research/<slug>.md`, under 700 words, with: core facts (each with a fetched source URL), numbers that matter, trade-offs, common interview probes and wrong answers, real-world examples, a coverage checklist from hellointerview.com (topic names only), two animation ideas as step lists, sources. Mark anything not verified as `UNVERIFIED`.
2. **Write (stronger model, e.g. Sonnet 5.5).** One agent per 3 to 5 lessons. Reads this file, the fact sheets, and two template lessons. Writes the MDX and its components, and verifies them. A wrong lesson is costly and hard to spot, so do not give writing to Haiku. If a Haiku result is weak, rerun that task on a stronger model. Do not retry Haiku in a loop.
3. **Verify (orchestrator).** Type check, scratch build, page sweep, link check, look at screenshots, spot-check numbers against the fact sheets.
4. **Integrate.** Fix cross-lesson links, duplicate questions, and tone. Update this file's status table.

Parallel writers must touch **only their own lesson files and their own new components**. They must not edit shared files: `sketch.tsx`, `FlowDiagram.tsx`, `SequenceDiagram.tsx`, `AnimFrame.tsx`, `Callout.astro`, `Quiz.tsx`, `QuestionCard.tsx`, `Layout.astro`, `global.css`, `syllabus.ts`, `content.config.ts`, `astro.config.mjs`, or another agent's lessons. If a shared file needs a change, report it to the orchestrator.

## 6. Verify before you report

- `npx astro check` shows 0 errors.
- Test build into a scratch folder: `npx astro build --outDir <scratch>`. Never build into `dist/` while others work. It must pass, including the `requires` order check and the duplicate-question check.
- Use the dev server at http://localhost:4321. Only one `astro dev` can run per project. Astro 7 runs it as a daemon: `npx astro dev status`, `npx astro dev logs`. If islands fail with Vite "Outdated Optimize Dep" 504s, verify on a scratch build served statically (`python3 -m http.server <port> -d <outDir>`) instead. If it will not start, a lesson frontmatter or MDX error is usually the cause: read the log.
- Screenshot the first, a middle, and the last step of every animation in light and dark. Look for overlapping text, clipped labels, arrows through boxes, wrong captions, empty areas. Fix and shoot again. Check one lesson at width 390.
- Drive each interactive widget with a script and check the numbers against a hand calculation.
- Sweep every lesson page at widths 1280 and 390. Pass means: no console or page errors, `scrollWidth` equals the viewport width, rendered SVG text at least 12px. Rendered size is `fontSize * (svgRenderedWidth / viewBoxWidth)`.
- Check every Further reading URL returns 200 (a 403 from a site that blocks scripts is acceptable if the page exists).
- Grep your lessons for research-process text and fix every hit: `grep -rniE "could not (load|open|read|find|confirm|verify)|did not (load|check|confirm|verify|read|test)|for (me|us)\b|we fetched|we looked for|not a quoted fact" <files>`. Zero hits is the bar (see Writing style).
- Keep helper scripts outside the repo (the session scratchpad). Install `playwright-core` there and launch `/usr/bin/google-chrome`. The old `pw/` helper folder no longer works.

## 7. Gotchas that cost time before

- Astro 7 ignores `markdown.rehypePlugins` unless an extra package is installed. Tables get their scroll frame from `components={{ table: Table }}` in `src/pages/learn/[...id].astro`. Do not add a rehype plugin.
- Content is cached: after edits to config, restart the dev server.
- Wrapped static diagram: an SVG that is a direct child of a `div` or `figure` gets the phone scroll rule. Keep that structure.
- `SketchSvg` collapses runs of spaces. For mono tables use explicit x positions.
- Hand font has no bold. Show emphasis with color.
- Do not leave a quote or colon at the start of the `summary` unquoted.
- Do not run a second dev server, and do not delete `node_modules/` or the `.astro/` cache while agents work.
- `astro build --outDir` under `/tmp` fails with EXDEV (cross-device rename). Build into a folder on the repo's disk, such as `~/.cache/<name>-dist`, and delete it after.
- Kill helper servers by PID. `pkill -f "http.server ..."` matches its own shell and kills it (exit 144).

## 8. Work queue

Work module by module, in syllabus order. Lessons in a module can be written in parallel (they may only `requires` earlier lessons). Suggested batches:

| Batch | Lessons | Notes |
|---|---|---|
| A | Module 6: queues, pubsub-logs, delivery-semantics, backpressure-dlq, cdc | Build a reusable `QueueViz` (buffer, workers, lag meter) and a partition/consumer-group visual once, then reuse. Sources: Kafka and RabbitMQ docs, outbox pattern write-ups, Debezium docs. |
| B | Module 7: failure-modes, timeouts-retries, circuit-breaker, rate-limiting, observability | Retries with and without jitter, circuit breaker state machine, token bucket. Sources: AWS Builders' Library, Google SRE book. |
| C1, C2 | Module 8: C1 postgresql, redis, cassandra, dynamodb, elasticsearch. C2 kafka, flink, zookeeper, temporal, api-gateway, blob-storage | Each page: what it is, its internal model (link the Module 4 to 6 lessons it builds on), when to use it, limits with verified numbers, interview phrases. Official docs are the primary source. |
| D1, D2 | Module 9: D1 scaling-reads, scaling-writes, real-time-updates, contention. D2 multi-step, large-blobs, long-running-tasks | Each pattern is a composition of earlier lessons. Show the "builds on" graph and a before/after QPS meter. |
| E | Module 10: proximity-search, time-series, big-data-structures, vector-databases, ids-and-time | Geohash and quadtree, Bloom filter, HyperLogLog, HNSW, Snowflake IDs. Compute examples by hand and show them. |
| F1 to F5 | Module 11 Case Studies, 24 lessons in table order, about 5 per batch | See the template below. |
| G | Module 12 In the Wild: discord-messages, figma-multiplayer, shopify-inventory, slack-job-queue | Research-heavy. Primary source is the company's engineering post. Show a "before and after" diagram. State what is the company's claim and what is our reading. |

### Case study template (Module 11)
Follow the six steps from `00-orientation/design-method.mdx` as h2 sections: Requirements (functional, below the line, non-functional with numbers), Core entities, API, Data flow (only if the problem needs it), High-level design, Deep dives. Then Trade-offs, Interview lens, Check yourself, Further reading.
- Animation 1: the high-level design **builds up step by step**, one box per requirement, each step naming which requirement it satisfies. Use `DesignBuild` from `src/components/anim/DesignBuild.tsx`: give each node and edge a `step` (when it appears) and each step a `req` label such as `FR1: shorten a URL`. New nodes highlight and new edges draw in accent automatically. Wrap it in a small per-lesson component (e.g. `BitlyBuild.tsx`) that holds the data.
- Animation 2 or interactive: one deep dive (for example ID generation, fan-out, or the hot key) with a toggle between a naive design and the improved one. Use `DesignCompare` from the same file (variants, each with its own nodes, edges, and steps; per-step `tones` recolor nodes).
- Include one `Diagnose` for a failure. No `Ballpark` (see Numbers policy).
- Each case study adds 1 or 2 new ideas and **links back** to the lessons that taught the parts (`requires` and inline links). Do not re-teach a mechanism. Point to it.
- Order and "new ideas" per case study are in section 2 of the plan: `/home/ll-kv-kirababu/.claude/plans/i-need-to-create-delightful-crescent.md`.

## 9. Prompt template for a writer agent

```
You are an expert system-design teacher and front-end engineer. Read
design/NEXT_LESSONS.md and design/DIAGRAMS.md first and follow them exactly.
Read src/content/lessons/04-data/consensus.mdx and the lesson components it uses.

Your slice: write these lessons in src/content/lessons/<module>/: <slug list>.
Fact sheets (verified, with sources): <scratch>/research/<slug>.md. Verify any
UNVERIFIED claim against a primary source or drop the number.
Existing components you may reuse: <names>.
Touch only your own lesson files and new component files. Do not edit shared files.
Verify per section 6. Final report under 200 words: lessons written, components
created, shared-file problems found, anything unverified.
```

## 10. Definition of done for a batch

All lessons written, check and scratch build pass, sweep is clean at both widths, every animation step viewed, widgets tested, links checked, no duplicate questions. The orchestrator updates the status table in section 1 and the project memory note.

## Decide blocks (2026-12-04)

A `Decide` is a requirement-first drill: the reader reads the limits, picks a design, then sees why every option wins or loses here. Component: `src/components/lesson/Decide.tsx`. Plan and rationale: `design/DECISION_FIRST.md`. Import with a relative path and use `client:visible`. The block must end with a line that is only `/>` (the audit and the home puzzle bank both read it).

Write each block with props in this order: `id`, `title`, `scenario` (plain double-quoted strings, no inner double quotes), then `limits`, `steps`, and optionally `worked`.

1. **Requirement.** `scenario` is 1 to 3 sentences about a real product. No term the lesson has not taught. The kid test applies.
2. **Limits.** 3 to 5. Kinds: `must` and `nice` only. At least one `must`. Put context the reader needs (for example a managed queue is available) in the scenario. Do not add team size or other background that decides nothing. Each step names one `decidingLimit`: the limit that separates the right option from its closest rival. Name it before you write the options.
3. **Options.** 3 or 4 per step. Each is a real design some team would ship. Every wrong option has `rightWhen`: the situation where it would be the right choice. If you cannot write one, replace the option.
4. **`why` text.** 1 to 3 sentences, design terms only. Never refer to another option by letter or position: the order is shuffled per attempt. Numbers policy applies: no number carries the answer.
5. **Twist.** Add one `twist` step. It changes exactly one limit (`change: { limitId, text }`). If the changed limit was `nice`, add `kind: 'must'` to `change`: a limit that decides the answer must read as a requirement (the audit enforces this). The twist text must force the decision: no option such as "stay as it is" may still satisfy every limit. About 1 in 3 twists across a module should have the old design as the right answer. Options are full designs, never "keep" or "switch".
6. **AI check.** An `ai-check` step in about 1 in 3 blocks, only where AI output really goes wrong in that topic. Show 4 to 8 lines of code or a 3-line design summary in `code`. The right answer is one design flaw the lesson taught. Never style or naming. The wrong options are plausible remarks that are fine or irrelevant.
7. **Stance.** Name components ("the worker checks a record"), never "your code".
8. **No answer leaks.** The right option is not the longest, not the only one with a technical term, and not the only one that repeats the requirement's words. Vary the answer position between blocks. `python3 scripts/quiz-audit.py` flags the longest-option leak.
9. **`worked`.** Use it only for the first Decide a reader meets in a module. It shows step 1 solved. It is not recorded.
10. **Style.** No level tags. Define a term in one plain clause at first use.

Checks: `python3 scripts/quiz-audit.py` reports structure errors for every Decide block and always exits 1 on them. Answer leaks fail only with `--strict`. The quiz part of `--strict` already fails on about 128 old questions, so it does not gate yet.

Results are stored by the block's `id` in `sd-drills` (`src/lib/mastery.ts`). `Diagnose` also writes there. Keep every drill `id` unique across the site.


## Header questions

Each lesson has `questions:` in its frontmatter. The lesson header shows them under "After this lesson you can answer:".
Write 2 or 3. Each one is a question the lesson answers. 80 characters or fewer, plain words, no arithmetic, never "your".
Do not copy a sentence from the opening section. A lesson with no `questions:` shows its summary instead.
