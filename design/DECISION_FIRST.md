# Decision-first plan

Status: plan v2, 2026-12-04. Phases 1, 2 and 3 built the same day. Pilot tests by the user (2.4) and fixes from them (3.1) are still open.
Owner: orchestrator (main session). Workers draft content only after the pilot passes.
The implementation checklist is in section 12.

## 1. Thesis

AI agents now write most of the code. An engineer's value moves from typing code to making decisions:

- which design fits these requirements,
- what is wrong in a running system,
- what an AI proposal missed.

Compare a calculator. It does long division, but the user must still know what division means. Without that, the user cannot notice when an answer is 10 times wrong. Uptime teaches the base ideas and the judgement. The machine does the rest.

Uptime already leans this way: the numbers policy, the system-design stance, trade-off tables, Diagnose puzzles and Module 17. This plan makes the idea explicit and practised, not only implied.

**Site line:** AI writes the code. You make the call.

## 2. What a learner can do after this change

1. Read a requirement and name the 2 or 3 designs that could fit.
2. Pick one, and name the requirement that decides it.
3. Say what would make them change their pick.
4. Read an AI design or code snippet and find the flaw that matters.
5. Read incident evidence and find the cause before the fix.

Item 3 is the important one. Someone who can recall facts can do 1 and 2. Only someone who understands the trade-off can do 3.

## 3. Teaching design

| Learning idea | What it means | How we apply it |
|---|---|---|
| Retrieval practice | Pulling an idea out of memory makes it stick better than reading it again. | The learner picks before any explanation appears. Nothing is revealed early. |
| Transfer through variation | A skill transfers only if it was practised in more than one setting. | Every Decide block has a **twist**: one requirement changes, and the right answer may change with it. |
| Explained wrong answers | Wrong options built from real misconceptions teach the most. | Every option gets its own explanation. Each wrong option must be right somewhere else, and the explanation says where. |
| Calibration | Learners should know how sure they are, not only whether they are right. | Reuse the Sure / Think / Guess step and `POINTS` from `src/lib/mastery.ts`. |
| Worked example, then fading | Show one full solution first, then hand more of the work to the learner. | The first Decide in a module can show step 1 solved, with the reasoning. Later blocks do not. |
| Interleaving | Mixing topics in practice beats doing one topic in a block. | The daily puzzle draws from Decide and Diagnose across all lessons. The drills page has a "mixed" mode. |
| Spacing | Reviewing after a gap beats reviewing straight away. | A missed or guessed drill is due again after 1, 3 and 7 days. The drills page shows a "Due" list. |
| Self-explanation | Saying why in your own words builds understanding. | A wrong "Sure" pick asks for a one-line reason, as QuestionCard already does. |

**Rule for every drill: there is no universally best answer.** The requirement decides. If an option is never right, delete it.

## 4. The three drill types

All three use the same card frame, so a learner learns the interface once.

| Drill | Starts from | Learner does | Exists? |
|---|---|---|---|
| **Decide** | A requirement and its limits | Picks a design, then picks again after a twist | New |
| **Diagnose** | An incident and dashboard facts | Picks the cause, then the fix | Yes, about 200 blocks |
| **AI check** | An AI agent's design or code snippet | Finds the flaw that matters most | New, as a Decide step type |

## 5. Decide component (UX spec)

File: `src/components/lesson/Decide.tsx`. Same house style as `Diagnose.tsx`: thin `line` border, `surface` fill, mono eyebrow, ok and bad colours. No new visual language. No sliders or calculators (animation value test, NEXT_LESSONS.md section 4).

### 5.1 Card anatomy

```
┌──────────────────────────────────────────────────────────┐
│ DECIDE · Checkout orders                                 │  eyebrow (mono)
│                                                          │
│ An order service takes payments from a mobile app.       │  requirement (1-3 sentences)
│                                                          │
│ ┌ Limits ─────────────────────────────────────────────┐ │
│ │ ● Must    A payment is never charged twice          │ │  must-haves first
│ │ ● Must    Steady load that one database can carry   │ │
│ │ ○ Nice    Order history loads fast                  │ │  nice-to-haves after
│ │ ◆ Fixed   Team of 3, one cloud region               │ │  fixed context
│ └─────────────────────────────────────────────────────┘ │
│                                                          │
│ 1/2  Which design fits best?                             │
│ How sure?  [Sure] [Think] [Guess]                        │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ A  One Postgres primary, idempotency key per payment │ │
│ │ B  Cassandra, write to any node                      │ │
│ │ C  Queue first, write to the database later          │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘
```

After a pick, every option opens its own reason:

```
│ ✓ A  Yes. One primary puts all writes in one order. The  │
│      idempotency key stops a retry from charging twice.  │
│ ✗ B  Not here. Writes to different nodes can conflict,   │
│      and "never twice" needs one writer.                 │
│      Right when: write volume is huge and a duplicate is │
│      cheap to fix later.                                 │
│ – C  Not here. The queue still needs dedupe, and the     │
│      customer gets no answer at checkout.                │
│      Right when: the work can finish later (emails,      │
│      reports).                                           │
│                                                          │
│ Deciding limit: "never charged twice"                    │
```

After the pick, the deciding limit is highlighted in the Limits box. That teaches the habit: find the one requirement that rules out the others.

### 5.2 The twist step

```
│ 2/2  TWIST: the business expands to 5 regions, and       │
│      customers in each region need fast checkout.        │
│      Does your pick still hold?                          │
│ [Keep A]  [Switch to B]  [Switch to C]                   │
```

- The changed limit shows in the Limits box with a "changed" tag. Nothing else on the card moves.
- Options may also be new designs, not only "keep" or "switch".
- "Keep" must be right in about 1 in 3 twists across a module. Otherwise learners learn "the twist always flips it".

### 5.3 AI check step (optional last step)

```
│ 3/3  AI CHECK: an agent proposed this retry wrapper.     │
│      ┌ code, 4-8 lines, mono ──────────────────────────┐ │
│      │ for i in range(5):                              │ │
│      │     try: charge(card, amount); break            │ │
│      │     except Timeout: sleep(1)                    │ │
│      └─────────────────────────────────────────────────┘ │
│      What is the most serious problem?                   │
```

- The code is short and exists only to be read. The question is about design, never syntax.
- The right answer is a design flaw (no idempotency key, no backoff, a retry on an unsafe call). Never style or naming.
- Use it in about 1 in 3 Decide blocks, where AI output really goes wrong in that topic.

### 5.4 Interaction rules

- Commit before reveal: confidence first, then the pick, as in QuestionCard.
- One step visible at a time. Earlier steps stay above, read-only.
- Options shuffle per attempt (`seededOrder`). "Try again" reshuffles.
- End summary: "Clean call" or "1 of 2 right", plus the deciding limit of each step in one line.
- Mobile (375 px): the Limits box stacks above the question. Option buttons are at least 44 px high.
- Keyboard: 1 to 4 picks an option. S, T and G set confidence. Keys work only while the card has focus.
- Screen readers: the card is a `role="group"` labelled by its title. The reveal text goes to an `aria-live="polite"` region.
- `data-pagefind-ignore` on the card, so answers stay out of search.
- Colour is never the only signal. Every state also shows ✓, ✗ or –.
- Each finished attempt is saved to the drill store (section 5.6).

### 5.5 Props

```ts
interface Limit { id: string; kind: 'must' | 'nice' | 'fixed'; text: string }
interface DecideOption { text: string; why: string; rightWhen?: string }
interface DecideStep {
  kind: 'pick' | 'twist' | 'ai-check';
  prompt: string;
  change?: { limitId: string; text: string };   // twist only
  code?: string;                                 // ai-check only
  options: DecideOption[];
  answer: number;
  decidingLimit: string;                         // a Limit id
}
interface Props {
  id: string; title: string; scenario: string;
  limits: Limit[]; steps: DecideStep[];
  worked?: boolean;                              // show step 1 solved
}
```

### 5.6 Drill store

Today no drill saves its result: Diagnose keeps state only in memory, and the daily puzzle is one date-hashed pick that links to its lesson. Spacing, the "Due" list and calibration need a store.

- New key `sd-drills` in `src/lib/mastery.ts`: `{ [drillId]: { last: number; right: boolean; confidence: Confidence | null; due: number; box: 0 | 1 | 2 | 3 } }`.
- Box steps: miss or guess resets to box 0 (due in 1 day). A right pick moves up one box: 1 day, 3 days, 7 days, then done.
- Drill id: the block's own `id` prop (for example `queues-booking-email`). It is unique across the site and stable if blocks move. The hub's `lessonId#index` key stays separate.
- `Diagnose.tsx` also writes to this store, so both drill types share spacing.
- Read and write only in effects or handlers, never during render (the rule at the top of `mastery.ts`).

## 6. Where drills appear

| Surface | Change | Why |
|---|---|---|
| **Home hero** | Headline: "AI writes the code. You make the call." Subline names the three skills: choose, diagnose, review. | The site states its purpose in the first 5 seconds. |
| **Home "Why" band** | A short band below the tracks: the calculator comparison and the 5 outcomes, with a link to one live Decide in a lesson. | Same message as a page, with no extra route to keep up. |
| **Lessons** | One Decide right after the Trade-offs table. Diagnose stays in Check yourself. | The learner uses the table while it is fresh. |
| **Daily puzzle** (home) | The bank regex in `index.astro` adds `Decide`. The kind label shows Decide, Diagnose or Ballpark. The empty-state text names Decide too. | More variety at almost no cost. |
| **Drills page** (`/drills/`) | Every drill, with filters: track, part, type. Tabs: All, Due, Missed. | Practice and interview prep in one place. Build it last. |
| **Track home** | Each Part checkpoint links to that part's drills on `/drills/`. | The "can do" lines get a way to test them. |

## 7. Content authoring rules

These go into NEXT_LESSONS.md as a "Decide blocks" subsection after the pilot.

1. **Requirement:** 1 to 3 sentences, a real product, no term the lesson has not taught.
2. **Limits:** 3 to 5. At least one must. Exactly one limit decides each step, and the author can name it.
3. **Options:** 3 or 4. Each is a real design some team would ship. Each wrong option has `rightWhen`. If you cannot write one, replace the option.
4. **Why text:** 1 to 3 sentences, design terms only. Follow the numbers policy: no numbers outside the 8 number lessons, except a `~` anchor that explains a choice.
5. **Twist:** change one limit only. About 1 in 3 twists per module are "keep".
6. **AI check:** 4 to 8 lines of code, or a 3-line design summary. One flaw that matters, and it is a failure mode the lesson taught.
7. **Stance:** name components ("the payment service retries"), never "your code".
8. **No answer leaks:** the right option is not the longest, not the only one with a technical term, and does not repeat the requirement's words.
9. **Style:** the same kid test and term rules as lesson text. No level tags.

## 8. Rollout

Each phase ends with a check. Do not start the next phase until the check passes.

| Phase | Work | Check to pass |
|---|---|---|
| **0. Messaging** | Hero copy, Why band, track taglines. | User approves the copy. `npm run build` passes. |
| **1. Component and store** | `Decide.tsx`, the `sd-drills` store, Diagnose writes to it, daily puzzle picks up Decide. | Build passes. Keyboard-only run works. 375 px looks right. Store survives a reload. |
| **2. Pilot content** | Main session writes 3 blocks, in `04-data/sql-vs-nosql`, `06-async/queues` and `ai/a6-agents/workflows-vs-agents`. | User does all 3 cold. Each takes 2 to 4 minutes. User agrees each wrong option is plausible. |
| **3. Tune and guard** | Fix what the pilot showed. Add authoring rules to NEXT_LESSONS.md. Extend `scripts/quiz-audit.py` for Decide. | `python3 scripts/quiz-audit.py --strict` passes. |
| **4. Scale** | Haiku workers draft one Decide per lesson, 3 to 5 lessons per worker, by part. Main session reviews every block. | Audit passes. User does 1 in 5 blocks cold as a spot check. |
| **5. Drills page** | `/drills/` with filters and the All, Due, Missed tabs. Part checkpoints link to it. | Works with empty and with full `sd-drills`. |
| **6. Syntax audit** | Workers list code walkthroughs and config syntax. Main session cuts each to the idea it shows. | No code block over 15 lines without a stated design reason. |

## 9. How we know it works

The site has no analytics. Use local signals and direct tests.

- **Pilot test.** 2 or 3 engineers do the pilot blocks cold and think aloud. Watch for options they call obviously wrong (too easy), confusion about the limits (bad requirement), and right answers they cannot explain (guessing).
- **Calibration (from `sd-drills`).** "Sure" picks should be right much more often than "Guess" picks. If not, the explanations do not teach the deciding limit.
- **Twist recovery.** A learner who misses step 1 should mostly get the twist right. That shows the step 1 reveal teaches.

## 10. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| One obvious answer | Recall, not judgement | Every wrong option needs `rightWhen`. Pilot users flag easy blocks. |
| "It depends" with no winner | The learner learns nothing | Exactly one deciding limit per step. |
| Worker drafts with wrong facts | The site teaches errors with confidence | Main session reviews every block. The audit checks structure, not truth. |
| Drill fatigue | Learners skip blocks | One Decide per lesson. AI check in about 1 in 3. |
| Code cut too far | Learners cannot review agent output | Keep short sketches. Phase 6 cuts long walkthroughs only. |
| `sd-drills` grows large | Slow localStorage reads | One small record per drill: about 250 lessons gives a few hundred records. Fine. |

## 11. Decisions (defaults taken, the user can change any)

1. Hero line: "AI writes the code. You make the call."
2. Why content: a band on the home page, not a separate page.
3. Pilot: two backend lessons and one AI lesson (section 8, phase 2).
4. AI check: about 1 in 3 Decide blocks, not every block.

## 12. Implementation checklist

### Phase 0: Messaging
- [ ] 0.1 Hero headline and subline in `src/pages/index.astro`.
- [ ] 0.2 Why band in `src/pages/index.astro`: calculator comparison, 5 outcomes, link to a live Decide.
- [ ] 0.3 Review track taglines and the "Building with AI" part text in `src/lib/tracks.ts`.
- [ ] 0.4 Update the meta description in `src/layouts/Layout.astro` if it repeats the old pitch.

### Phase 1: Component and store
- [x] 1.1 `sd-drills` store in `src/lib/mastery.ts`: types, `loadDrills`, `recordDrill(id, right, confidence)`, `dueDrills(now)`, box steps 1/3/7 days.
- [x] 1.2 `src/components/lesson/Decide.tsx`: limits box, confidence step, pick, per-option reveal with `rightWhen`, deciding-limit highlight.
- [x] 1.3 Twist step: changed-limit tag, "keep" support.
- [x] 1.4 AI-check step: mono code block, design-only options.
- [x] 1.5 `worked` mode: step 1 shown solved.
- [x] 1.6 End summary and "Try again" with reshuffle.
- [x] 1.7 Accessibility: group label, `aria-live` reveal, focus-scoped keys, symbols beside colour.
- [x] 1.8 Mobile layout at 375 px; 44 px option buttons.
- [x] 1.9 `Diagnose.tsx` calls `recordDrill` when finished.
- [x] 1.10 Daily puzzle in `src/pages/index.astro`: add `Decide` to the bank regex, kind label, empty-state text.

### Phase 2: Pilot content
- [x] 2.1 Decide in `04-data/sql-vs-nosql.mdx`, with a twist.
- [x] 2.2 Decide in `06-async/queues.mdx`, with a twist and an AI check.
- [x] 2.3 Decide in `ai/a6-agents/workflows-vs-agents.mdx`, with a twist.
- [ ] 2.4 User does all 3 cold. Record notes here. (Open. Pages: `/learn/backend/04-data/sql-vs-nosql/`, `/learn/backend/06-async/queues/`, `/learn/ai/a6-agents/workflows-vs-agents/`.)

### Phase 3: Tune and guard
- [ ] 3.1 Fix the component and blocks from pilot notes. (Self-review done: option-length leaks fixed, Limits row layout fixed. User notes still open.)
- [x] 3.2 "Decide blocks" subsection in `design/NEXT_LESSONS.md` (section 7 rules), and add Decide to the lesson template's Trade-offs step.
- [x] 3.3 `scripts/quiz-audit.py`: parse `<Decide` blocks. Structure errors always exit 1. Leaks fail with `--strict`. The old quiz part of `--strict` already exits 1 (128 flagged questions), so the gate is not on yet. Check answer in range, every option has `why`, every wrong option has `rightWhen`, `decidingLimit` names a real limit, twist has `change`, ai-check has `code`.

### Phase 4: Scale
- [ ] 4.1 Worker brief: section 7 rules, one lesson example, output format.
- [ ] 4.2 Backend parts, one worker batch per part (Haiku 5.5). Main session reviews each block.
- [ ] 4.3 AI track parts, same process.
- [ ] 4.4 Spot check 1 in 5 blocks cold.

### Phase 5: Drills page
- [ ] 5.1 `src/pages/drills.astro`: build-time bank of all Decide and Diagnose blocks (shared with the hub's bank code).
- [ ] 5.2 Filters (track, part, type) and tabs (All, Due, Missed) from `sd-drills`.
- [ ] 5.3 Each Part checkpoint on the track home links to `/drills/` filtered to that part.
- [ ] 5.4 Add `/drills/` to the site nav.

### Phase 6: Syntax audit
- [ ] 6.1 Worker sweep: list every code block over 15 lines and every config or flag walkthrough, with file and line.
- [ ] 6.2 Main session cuts each one to the idea it shows, or states the design reason to keep it.
