# Density pass: plan and status

Goal: a reader learns the same ideas from fewer lessons and fewer words. Cut repetition, reference lists, and side facts. Never cut the mechanism, the failure story, or the trade-off.

Done before this plan (2026-12-23): AI modules "How Models Work", "Speed and Cost of a Model Call", and "Calling Models from Your App". Use these as the pattern:
- merged lesson: `src/content/lessons/ai/a3-llm-apis/multi-provider-gateway.mdx`
- trimmed lesson: `src/content/lessons/ai/a3-llm-apis/streaming.mdx`

Counts at the start of this plan: AI 145 lessons, about 383,000 words. Backend 124 lessons, about 266,000 words. A count includes tables and code, and leaves out imports, quizzes, drills, and Further reading.

## Status

Update this table after every phase. A new session continues from the first phase that is not done.

| Phase | Work | Status |
|---|---|---|
| 1 | AI: Prompts and Context, How Agents Work, Running Agents Reliably. Merges 1 to 3 | done 2026-12-23 |
| 2 | AI: Security and Guardrails, Operating AI in Production. Merges 4 and 5 | done 2026-12-23 |
| 3 | Backend: merges 7 and 8, the three possible backend merges, case study split, trim Building Systems with AI and Shipping Changes Safely | done 2026-12-23 |
| 4 | AI: Real Systems, Measuring Quality | done 2026-12-24 |
| 5 | AI optional modules: Fine-tuning, Voice/Image/Video, Recommendations/Ads/Fraud, Training Large Models (merge 6), Inside an Inference Server | done 2026-12-24 |
| 6 | Final check of the whole site, both track homes, and the docs | done 2026-12-24 |

## Approved merges

| # | Merge | Reason |
|---|---|---|
| 1 | `a4-context/compaction` + `a6-agents/long-running-context` | Both clear old tool results and keep notes outside the window |
| 2 | `a6-agents/subagents` + `a7-agents-prod/multi-agent-orchestration` | Same fan-out, brief, and cost warning |
| 3 | `a6-agents/agent-loop` + `a7-agents-prod/loop-control` | Both teach stop conditions and errors that compound |
| 4 | `a9-llmops/versioning` + `a15-craft/model-migration` | Fixed model names, switching, rollback |
| 5 | `a10-safety/prompt-injection` + `a10-safety/lethal-trifecta` | Same attack, same fix: cut the exit |
| 6 | `e2-training/failures-at-scale` + `e2-training/llama3-reliability` | The second is the worked example of the first |
| 7 | `08-technologies/blob-storage` + `09-patterns/large-blobs` | Signed URLs, multipart upload, CDN |
| 8 | `05-caching/why-cache` + `05-caching/cache-placement` | Two halves of one idea |

AI paths are under `src/content/lessons/ai/`, backend paths under `src/content/lessons/`. If a full read shows that a merge would make a worse lesson, keep both, trim them, and write the reason here.

## Possible merges: decide after a full read

Merge only if more than about a third of the ideas repeat AND the result stays under 2,000 words. Otherwise keep both and remove the repeated part from one. Record each decision here.

- `workflows-vs-agents` + `agents-as-graphs`
- `loop-patterns` + `planning`
- `vector-db-filters` + `retrieval-permissions`
- `long-documents` + `graphrag-longctx`
- `media-evals` + `video-evals`
- `features-store` + `training-serving-skew`
- `06-async/pubsub-logs` + `08-technologies/kafka`
- `04-data/cap-pacelc` + `04-data/consistency-models`
- `11-breakdowns/ticketmaster` + `11-breakdowns/flash-sale`

## Reorganize

- **Backend Case Studies (28 lessons).** Mark about 12 as core and the rest as extra practice. Delete nothing and change no URL. The core set must cover different problems, not two of the same kind.
- **`a10-safety/owasp-llm10`.** Turn it into a short checklist page that links to the lesson for each entry.

## Word targets

A target is a guide. Do not pad a lesson to reach it, and go over it when the idea needs the room.

| Kind | Target |
|---|---|
| Core concept lesson | 900 to 1,400 |
| Merged lesson | 1,500 to 2,000 |
| Optional or advanced lesson | 1,500 to 2,200 |
| Case study, AI | 2,500 to 3,200 |
| Teardown of a real system | 1,500 to 2,200 |

## Out of scope

- Backend modules 0 to 3 (Orientation, First Principles, Networking, API Design), and Asynchronous Systems, Reliability, and In the Wild. Exceptions: link fixes, and the Kafka and pub/sub decision above.
- Backend modules not named in the phase table. Their lessons are already near 2,000 words. Touch only the lessons named in a merge.
- The three finished AI modules, except for link fixes.
- New lessons, new widgets, visual redesign.

## Method for one group of lessons

1. **Check the repo first.** Run `git status` and `git log -3`. Another session may be editing. Do not revert or overwrite changes you did not make. If a lesson in the group changes while you work, start again from the new text.
2. **Snapshot** the originals to the scratchpad.
3. **Read every lesson in the group in full**, with its quiz, drills, and widget captions.
4. **List the ideas.** Each idea gets one home. Everywhere else it becomes one sentence and a link.
5. **Write the new prose.** Open with a concrete failure, then the naive way, the mechanism, the trade-off. Define a term before the first diagram or table that uses it.
6. **Reuse the old quiz, drill, and widget blocks** by script, so that ids and progress stay the same. Keep 4 to 6 questions. Drop a question if the lesson no longer teaches its answer.
7. **Keep facts honest.** Reuse only facts in the old text or in a source you open now. Keep a date beside prices and limits. Never invent a number.
8. **Merges.** Keep the URL that more lessons link to, unless its place breaks the order of prerequisites. Then:
   - remove the other entry from `src/lib/syllabus.ts` or `src/lib/ai-syllabus.ts`
   - add a redirect in `astro.config.mjs`
   - fix `requires` (1 to 3 lessons, all earlier in the course) and all links
   - delete the old file only after its content has moved, and only if git holds the current version
   - delete a widget only when nothing imports it
9. **Check the lessons that link here.** Find each sentence elsewhere that says "the X lesson showed / covers / gave". Fix it if the trimmed lesson no longer does that. Search widget captions in `src/components` too.

## Wording mistakes to search for in every group

- "your code", "your decision": use the system-design voice, such as "the app"
- plan ids (A3, E1) or module numbers in text: link by lesson title
- "the first option", "Option 2": the screen shuffles quiz options
- research process: "fetched on", "the page does not say", "could not confirm"
- text about a slider or a chart that is no longer on the page
- the same point made twice in a row

## Checks after every group

Run these at the same time where possible. Build to a scratch folder, never to `dist/`.

- `npx astro check`: 0 errors
- `npx astro build --outDir ~/.cache/sd-density-dist`, then the link check below, then delete that folder
- `python3 scripts/quiz-audit.py --strict`: no new flags in the changed lessons
- `python3 scripts/diagnose-audit.py`: no new leaks
- `node scripts/check-jargon.mjs`: read the hits for the changed lessons
- `node scripts/check-videos.mjs`
- Browser: open every changed lesson and every redirect, and step through the animations in merged lessons. The dev server can log "Outdated Optimize Dep" errors. Then check on the built site.

Link check, run inside the build folder:

```python
import re, os, glob
bad, n = {}, 0
for p in glob.glob('**/*.html', recursive=True):
    for h in set(re.findall(r'href="(/[^"#?]*)', open(p).read())):
        n += 1
        t = h.strip('/')
        if not (os.path.isfile(t) or os.path.isfile(os.path.join(t, 'index.html'))):
            bad.setdefault(h, []).append(p)
print(n, 'links; broken:', {k: v[:2] for k, v in bad.items()})
```

## After every phase

1. Update the status table and the decisions in this file.
2. Update the "Site modules" table in `AI_SYSTEM_DESIGN_PLAN.md`: lesson counts and a merge note.
3. Update the number-lesson list in `design/NEXT_LESSONS.md` if one of those lessons merged.
4. Report: lessons and words before and after, merges done, merges refused and why, checks run, and what was not checked.

## Decisions log

### Phase 1

- **Merge 1 done.** The URL `a4-context/compaction` stays. It comes earlier in the course and needs no agent lesson.
- **Merge 2 done.** The URL `a6-agents/subagents` stays. It has more links and comes earlier.
- **Merge 3 done.** The URL `a6-agents/agent-loop` stays. Most agent lessons link to it.
- **`long-documents` + `graphrag-longctx`: merged** into `a5-rag/graphrag-longctx`. About 4 of 9 ideas repeated: the cost of the whole prompt, caching, the lost middle, and map-reduce. It sits in the RAG module because it needs retrieval first.
- **`vector-db-filters` + `retrieval-permissions`: kept both.** Only the post-filter failure repeats, about 1 idea in 4. It now lives in `vector-db-filters`.
- **`workflows-vs-agents` + `agents-as-graphs`: kept both.** Only the step budget and the cycle repeat. One is about who controls the steps, the other about the runtime.
- **`loop-patterns` + `planning`: kept both.** They fix different failures: a wrong answer, and drift in a long task. Plan-execute-replan now lives only in `planning`.
- Approval tiers and approval fatigue live in `human-in-the-loop`. `agent-ux` links to it.
- The credential proxy lives in `sandboxes-code-execution`.
- Quiz questions that tested benchmark scores or API trivia were dropped with the text that taught them.
- The other lessons in Search and Retrieval are not named in any phase, so they were not changed.

### Phase 2

- **Merge 4 done.** The URL `a9-llmops/versioning` stays. It has more links and other lessons require it. The ten migration steps became nine short ones.
- **Merge 5 done.** The URL `a10-safety/prompt-injection` stays. The three legs are now the main idea, and the attack is the opening story.
- `owasp-llm10` is a checklist: one table with a control, a test, and a lesson link for each entry.
- Homes: entry and exit points in `threat-model`, retries against a filter and the Rule of Two in `prompt-injection`, tool poisoning and pinning in `tool-permissions`, the 2025 server incident in `incident-response`.
- The widget `Ai10ThreatOwasp` was deleted. It mapped the OWASP list a second time, and `Ai10OwaspMap` on the checklist page already does that.

### Phase 3

- **Merge 7 done.** The URL `08-technologies/blob-storage` stays. It comes earlier in the course, and more lessons link to it.
- **Merge 8 done.** The URL `05-caching/why-cache` stays. It opens the module.
- **`pubsub-logs` + `kafka`: kept both.** About 40% repeats (partitions, keys, groups, offsets). But one lesson with both would need five animations and more than 2,000 words. The repeated part of `kafka` is now one paragraph and a link. `kafka` is about durability and commits.
- **`cap-pacelc` + `consistency-models`: kept both.** Less than a third repeats. One is about a network split, the other about what a read may return.
- **`ticketmaster` + `flash-sale`: kept both.** The waiting room and the hold with an expiry repeat. The core problems differ: one row per seat, and one shared counter. `flash-sale` links to `ticketmaster` for the waiting room.
- **Case Studies split.** "Case Studies" has 12 core lessons: bitly, rate-limiter, dropbox, ticketmaster, news-feed, whatsapp, uber, web-crawler, ad-click-aggregator, job-scheduler, payment-system, google-docs. The new last module "More Case Studies" has the other 16. It is an optional part of the backend track. No URL changed.
- **Building Systems with AI and Shipping Changes Safely: 13 lessons trimmed, none merged.** Lists of "what experienced teams know" and most study statistics are gone. The evidence about speed lives only in `driving-coding-agents`. Expand and contract lives in `schema-migrations`.

### Phase 4

- **No merges.** None was planned for these modules, and the full read found none.
- **Nine case studies: 51,853 to about 15,100 words.** They are shorter than the target of 2,500 to 3,200. Price tables, latency sums, "staff vs senior" tables, and lists of vendor quotes are gone. Each keeps the bar, the test plan, the naive design, the build animation, two to four deep dives, the failure table, the puzzle, and the drills.
- **Six teardowns: 23,851 to about 6,500 words.** The "company claim" labels and the full number tables became one sentence at the top. Each teardown now teaches ideas to copy, and says when not to.
- **Measuring Quality.** The nine evals lessons were already short, so only the lists of "what experienced teams know" went. The best points moved into the text. `prompt-optimization` and `reading-benchmarks` were rewritten.
- Homes: what to drop when no GPUs are left in `chatgpt-assistant`, retry budget and token quotas in `llm-gateway`, hand-over by the cost of an error in `support-agent`, leaks between tenants in `agent-platform`, public benchmarks in `reading-benchmarks`, model retirement in `versioning`.

### Phase 5

- **Merge 6 done.** The URL `e2-training/failures-at-scale` stays. The training of Llama 3 is now its opening story and its worked example.
- **`features-store` + `training-serving-skew`: merged** into `e1-classic-ml/features-store`. Both opened with the same failure and taught one definition, two code paths, and the join by time.
- **`media-evals` + `video-evals`: kept both.** Much less than a third repeats. Video adds flicker, motion, and the choice of frames.
- **Five optional modules: 137,792 to about 43,400 words.** Most lessons are now 900 to 1,300 words, below the target of 1,500 to 2,200. Tables of published numbers, vendor claims, and lists of "what experienced teams know" are gone. The mechanism, the failure story, the animations, and the trade-offs stay.
- `data-parallel-zero` contained a pasted to-do list for animations, twice, in the middle of a section. It is gone from the lesson. The same list is in `ANIMATION_CHECKLIST.md`.
- `gpu-autoscaling` lost its worked example with numbers, as the numbers policy asks. The steps of the plan stay.
- Homes: goodput and the knee in `serving-engines`, preemption and shared blocks in `paged-attention`, chunked prefill in `continuous-batching`, the time between checkpoints in `mixed-precision-checkpoints`, hot experts in `parallelism-moe`.

### Phase 6

- Every lesson and every other main page was opened in a browser on the built site, and every step-through animation was stepped. No errors.
- The committed state was also built alone, without uncommitted work from other sessions. No broken links.
- The drills page groups by part. The 16 lessons of "More Case Studies" are under "Extra practice" there.
- Sentences in unchanged lessons that say what a trimmed lesson covers were checked. All still hold.

### Result

Counted from the start of phase 1. A count leaves out imports, quizzes, drills, and Further reading.

| | Lessons before | Lessons after | Words before | Words after |
|---|---|---|---|---|
| Backend | 124 | 122 | about 260,900 | about 228,100 |
| AI | 145 | 137 | about 374,700 | about 154,500 |
| Whole site | 269 | 259 | about 635,700 | about 382,600 |
