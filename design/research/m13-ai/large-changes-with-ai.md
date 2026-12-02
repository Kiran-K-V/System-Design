# Fact sheet: Large changes with AI

Lesson 7, `large-changes-with-ai`. Researched 2026-12-02 from fetched pages. UNVERIFIED means not confirmed.

## 1. Core facts

- Google's 2025 report (arXiv, 12 Jan 2025) says it is "not a research study." https://arxiv.org/html/2501.06972v1
- Google: "80% of the code modifications in the landed CLs were fully AI-authored." About 87% of AI code in the JUnit3-to-JUnit4 migration was committed unchanged. https://arxiv.org/html/2501.06972v1
- Google verification steps: builds and unit tests ("the two most common validations"); ML repair on failure; candidate ranking; AST checks that diff before and after trees; flag-cleanup checks; human pre-review; code review; careful rollout; limits on reviewer load. https://arxiv.org/html/2501.06972v1
- Google's research blog (18 Jul 2024): static tools find change sites (no AI). A fine-tuned Gemini model proposes edits. Compile, unit tests and ML repair validate them. Engineers review. https://research.google/blog/accelerating-code-migrations-with-ai/
- Airbnb (blog dated 1 Apr 2025) migrated about 3.5K Enzyme test files to React Testing Library. Author not confirmed. https://airbnb.tech/?p=366
- Airbnb pipeline, in order: RTL rewrite, Jest repair, automatic lint fix (no model), lint repair, type repair. Each stage must pass validation. A failed step retries with the errors and latest file sent to the model. https://airbnb.tech/?p=366
- Amazon's Jassy (Aug 2024 LinkedIn post, quoted by Simon Willison): "We estimate this has saved us the equivalent of 4,500 developer-years of work." Java 17 upgrades fell from "typically 50 developer-days to just a few hours." https://simonwillison.net/2024/Aug/24/andy-jassy-amazon-ceo/
- The "$260 million" figure appears only in an AWS blog title. The body was not fetched (UNVERIFIED). https://aws.amazon.com/blogs/devops/amazon-q-developer-just-reached-a-260-million-dollar-milestone
- OpenRewrite parses code into trees, applies recipes, and keeps formatting. The page does not say recipes are deterministic. https://docs.openrewrite.org/
- jscodeshift: a transform returns new source. `-d` is a dry run. `-p` prints output for review. https://github.com/facebook/jscodeshift

## 2. Numbers that matter

| Figure | What it measures | Date | Source |
|---|---|---|---|
| 80% | Landed code changes fully AI-authored (Google) | 12 Jan 2025 | Google arXiv HTML |
| about 87% | AI code committed unchanged (JUnit3 to JUnit4) | 12 Jan 2025 | Google arXiv HTML |
| about 50% | Time cut, engineer estimate (int32 to int64) | 12 Jan 2025 | Google arXiv HTML |
| 74.45% / 69.46% | LLM share of code changes / edits (39 migrations) | 13 Apr 2025 | https://arxiv.org/abs/2504.09691 |
| over 75% | AI character changes that land in the monorepo | 18 Jul 2024 | Google blog |
| 3.5K files; 6 weeks; 1.5 years | Airbnb scope, duration, manual estimate | 1 Apr 2025 | Airbnb post |
| 75% in 4 hours; about 900 failing | Airbnb first bulk run | 1 Apr 2025 | Airbnb post |
| 97%; just under 100 files | Airbnb automated share; files left manual | 1 Apr 2025 | Airbnb post |
| 40K to 100K tokens | Airbnb prompt size | 1 Apr 2025 | Airbnb post |
| 4,500 developer-years | Amazon estimate (quoted, not audited) | Aug 2024 | Simon Willison link |

## 3. Trade-offs

- Speed claims are estimates, not measured results.
- Google limited generated changes so reviewers were not overwhelmed.
- Retry loops cost tokens. Some Airbnb long-tail files needed 50 to 100 retries.
- Codemods are repeatable but cover only patterns you can write down. LLMs handle odd cases, but outputs vary.

## 4. Common interview probes

- "Why not let the LLM do the whole migration?" Wrong: "LLMs are accurate enough." Better: use deterministic steps where they exist, and validate every LLM step.
- "How do you know the migration is correct?" Wrong: "The tests pass." Better: builds, tests, AST diffs, human review, staged rollout.
- "Is 50% faster a measured result?" Wrong: "Yes." Better: it is an engineer estimate.

## 5. Real-world examples

- Google, Airbnb and Amazon: links in Section 1.
- Codemod tools: https://docs.openrewrite.org/ and https://github.com/facebook/jscodeshift

## 6. Animation ideas

A. Retry loop for one file
1. A file enters the stage "Enzyme to RTL."
2. The validator runs. A red error count appears.
3. The errors and latest file pack into a prompt bubble.
4. The model returns a new file, which replaces the old one.
5. The validator runs again. The count falls to zero.
6. The file moves on. If retries hit the cap, it drops into a "manual" bin.

B. Deterministic steps, then the LLM
1. A batch of files enters the pipe.
2. A lint auto-fix gear runs and clears some files with no AI.
3. The rest flow into an LLM lane.
4. Each LLM output passes a gate. Passing files continue.
5. Failing files route to a manual queue.

## 7. Diagnose puzzles (hypothetical)

1. Incident: An LLM migration edits 300 files and tests pass. A week later a logging call vanishes from payment code. Root cause: an out-of-scope line was deleted, and no before/after AST diff ran.
2. Incident: A codemod changes a date call in one locale, applied without a dry run. Root cause: the pattern matched code with different meaning. `-d` and `-p` would have shown it.

## 8. Sources

Fetched and loaded:
- https://arxiv.org/html/2501.06972v1
- https://arxiv.org/abs/2504.09691
- https://research.google/blog/accelerating-code-migrations-with-ai/
- https://airbnb.tech/?p=366
- https://simonwillison.net/2024/Aug/24/andy-jassy-amazon-ceo/
- https://docs.openrewrite.org/
- https://github.com/facebook/jscodeshift

Fetched, but no figures in the body: https://aws.amazon.com/blogs/devops/amazon-q-developer-just-reached-a-260-million-dollar-milestone (title only)

UNVERIFIED or not fetched: Jassy's LinkedIn post; the "$260 million" figure; Google's 2504 verification steps (abstract only); Airbnb author name.
