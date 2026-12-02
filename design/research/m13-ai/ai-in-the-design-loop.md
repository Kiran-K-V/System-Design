# Fact sheet: AI in the design loop

Lesson slug: `ai-in-the-design-loop`. Research date: 2026-12-02. UNVERIFIED = search snippet only, or fetch failed.

## 1. Core facts

- **Helps:** bounded drafting and critique. Equal Experts used a separate LLM "judge" prompt to flag logical flaws in generated ADRs (architecture decision records) before human review. https://www.equalexperts.com/blog/ai/accelerating-architectural-decision-records-adrs-with-generative-ai/
- **Hurts:** "clear, logical, and convincing LLM output sounds so credible that it discourages proper scrutiny." Same source.
- **Stripe, 2026-08-28:** AI "did not replace architectural judgment." Raw output "broke deeper invariants" and had "subtly wrong architectural claims." https://stripe.dev/blog/ai-didnt-write-our-sdk-it-changed-how-we-built-it
- **Uber PRD evaluator, 2026-05-12:** context helps. The AI reads "preloaded Uber context such as metric definitions." Lesson: "Frameworks beat generic critique." https://www.uber.com/blog/first-pass-prd/
- **Fowler, 2026-05-14:** idea of an LLM that interviews a human expert to verify a spec. SPDD (structured-prompt-driven development) [mid] authors: "Cutting humans out speeds things up, but it blocks the long-term skill growth." https://martinfowler.com/fragments/2026-05-14.html
- **Failure kinds:**
  - *Hallucinated numbers:* no fetched source measures this for design answers (UNVERIFIED). Closest measured case: fake package names.
  - *Stale APIs:* deprecated calls appear in completions. The abstract gives no headline rate. https://arxiv.org/abs/2406.09834
  - *Sycophancy:* OpenAI rolled back a GPT-4o update on 2025-04-29 for responses "overly supportive but disingenuous." https://openai.com/index/sycophancy-in-gpt-4o/
  - *Missing company context:* the model does not know your SLAs, costs, or incidents unless you supply them (inference).
- **Review aid:** Thoughtworks Radar (2026-11-04) lists LLM checks for "altered facts, conflicting statements, redefined acceptance criteria." It targets edited prose such as specs and ADRs. https://www.thoughtworks.com/radar/techniques/semantic-review-of-ai-edited-prose

## 2. Numbers that matter

- **METR, 2025-07-10:** 16 experienced developers, 246 tasks. With AI, tasks took **19% longer** (CI, confidence interval [junior]: +2% to +39%). Developers forecast 24% faster and afterwards believed 20% faster. https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
- **METR update, 2026-02-24:** data now "an unreliable signal." New estimates (negative = speedup): original developers -18% (CI -38% to +9%); new developers -4% (CI -15% to +9%). It does not say whether 19% still holds. https://metr.org/blog/2026-02-24-uplift-update/
- **DORA 2025 (2025-09-23):** AI is "an amplifier." Adoption 76% (2024) to 90% (2025). Throughput no longer tracks slowdowns (no figure). Instability still rising (no figure). 2024 baseline: -1.5% throughput and -7.2% stability per 25% adoption rise. https://www.techtarget.com/searchsoftwarequality/news/366631712/Google-DORA-Software-delivery-caught-up-to-AI-coding-tools (full PDF too large to read).
- **Stack Overflow 2025:** 84% use or plan to use AI. 33% trust accuracy, 46% distrust (n=33,244). 66% cite "almost right, but not quite" (n=31,476). https://survey.stackoverflow.co/2025/ai
- **GitClear (vendor, UNVERIFIED):** block duplication up 81% (40.3 to 73.0 per million changed lines, 2023 to 2026). Moved code 21% (2022) to 3.8% (2026 to date).
- **Addy Osmani, undated:** "maybe 80-85%" with better prompts. No data cited, so illustrative. https://addyosmani.com/agentic-engineering/the-70-percent-problem/
- **Hallucinated packages (arXiv, 2024-06-12):** 16 LLMs, 576,000 samples. Fake-package share at least 5.2% (commercial) and 21.7% (open-source). https://arxiv.org/abs/2406.10279

## 3. Trade-offs

- Faster drafts versus confident wrong numbers. Every number needs a source.
- Critic prompts find gaps but add review load. Stripe kept humans as judges.
- Perceived speed is not measured speed. METR developers felt 20% faster and measured 19% slower.

## 4. Common interview probes and wrong answers

- *"Can AI size our capacity?"* Wrong: "Yes, accurately." Right: plausible numbers. Check each against your traffic data.
- *"Does AI review the design doc?"* Wrong: "It catches everything." Right: it finds gaps it is asked to find, and it agrees with confident text.
- *"Does AI make developers faster?"* Wrong: "Surveys prove it." Right: surveys measure perception. METR found the opposite of what developers believed.

## 5. Real-world examples

- **Stripe, 2026-08-28:** a prototype with demo and docs in about two days. The author estimates two to three weeks without AI. https://stripe.dev/blog/ai-didnt-write-our-sdk-it-changed-how-we-built-it
- **Uber, 2026-05-12:** evaluator used by "dozens of PMs." No accuracy or time figures published. https://www.uber.com/blog/first-pass-prd/

## 6. Animation ideas

**A. The AI critic on a design doc**
1. A doc shows "Capacity: 10,000 writes/s". The line is highlighted.
2. A red-team prompt runs. Three objections appear in a side panel.
3. Objection 1 finds a missing failure case (retry storm). Its row turns green when accepted.
4. Objection 2 says "Postgres sharding is automatic." Its row gets an "unverified" tag.
5. A human ticks "verified" or "rejected" for each objection.
6. The doc diff shows the accepted edits. Rejected items stay grey.

**B. A hallucinated number meets a measurement**
1. A sentence reads "p99 under 50 ms." The number is highlighted.
2. An empty "source" slot appears beside it.
3. A benchmark result is pasted: 180 ms.
4. "50 ms" is struck through. The line reads "180 ms (measured)."
5. A capacity bar recalculates.

## 7. Diagnose puzzles

- **Incident:** a service sends 300 req/s to a vendor and gets HTTP 429. The design doc says the limit is "1,000 req/s." **Root cause:** the AI invented the limit, and no one checked the vendor docs. **Fix:** every limit needs a cited source.
- **Incident:** AI-written code calls a client-library method removed two versions ago. **Root cause:** the model's training data held the old API, and the prompt did not pin the version. **Fix:** pin versions and retrieve current docs.

## 8. Sources

Fetched and confirmed: the URLs cited above, plus https://survey.stackoverflow.co/2025/ai, https://simonwillison.net/2025/Oct/7/vibe-engineering/, https://martinfowler.com/fragments/2026-05-14.html, https://www.martinfowler.com/bliki/ArchitectureDecisionRecord.html (no AI mention), https://www.infoq.com/news/2025/09/dora-state-of-ai-in-dev-2025 (2025-09-29), https://research.google/pubs/dora-2025-state-of-ai-assisted-software-development-report/ (abstract only).

Failed or UNVERIFIED: gitclear.com (403 on all pages); thenewstack.io GitClear article (403); DORA PDF (too large); Equal Experts figures beyond the judge step.
