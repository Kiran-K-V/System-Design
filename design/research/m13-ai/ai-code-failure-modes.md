# Fact sheet: failure modes in AI-written backend code

Research date: 2026-12-02. "UNVERIFIED" means not confirmed on a fetched page.

## Terms

- **idempotency** [mid]: a repeated request gives the same result as one request.
- **exponential backoff** [mid]: each retry waits longer.
- **jitter** [mid]: random delay so that clients do not retry together.
- **race condition** [mid]: shared data changes between a read and a write.
- **N+1 query** [junior]: one query for a list, then one query per row.
- **resource leak** [mid]: a connection or file is opened and never closed.

## 1. Core facts

- Most common semantic errors: wrong logic direction and incorrect conditions. Most errors span several lines (Wang et al., ICSE 2025). https://arxiv.org/html/2406.08731v3
- The most common bug in one study is misinterpreting the prompt. Missing corner cases come second (Tambon et al., 2024). https://arxiv.org/html/2403.08937
- Across 72 studies, functional bugs are reported most. Hallucination and test bugs are studied least (Gao et al., Dec 2025). https://arxiv.org/html/2512.05239v1
- In Python, general logic and performance issues are the top two. No category covers database or ORM queries (arXiv 2503.06327). https://arxiv.org/html/2503.06327v3
- Vendor data: AI-assisted PRs have more I/O, error-handling and concurrency issues (CodeRabbit, Dec 2025). https://www.coderabbit.ai/blog/state-of-ai-vs-human-code-generation-report
- Vendor data: duplicated code rose sharply in 2024 (GitClear via DevClass; primary page 403). https://www.devclass.com/ai-ml/2025/02/20/ai-is-eroding-code-quality-states-new-in-depth-report/1626250
- Library drift: most generated examples for updated APIs fail without docs (arXiv 2604.09515). https://arxiv.org/abs/2604.09515
- Deprecated API usage in seven LLMs (arXiv 2406.09834, ICSE 2025). No rate in fetched text. https://arxiv.org/abs/2406.09834
- Retries multiply load across layers (AWS, Dec 2019). Set timeouts on every remote call. Retry only idempotent operations. https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
- Stripe: a reused idempotency key returns the saved result (undated). https://docs.stripe.com/api/idempotent_requests

**Most frequent categories (summary):** logic and functional bugs first, then performance or I/O, then syntax and style.

**Gaps (UNVERIFIED):** No empirical rate found for N+1 queries, missing indexes, unbounded queries, time zone bugs, swallowed errors, or missing idempotency in AI code. A search snippet (not fetched) reports about 15% resource leaks for one model (arXiv 2508.14727).

## 2. Numbers that matter

- **557** incorrect solutions, six LLMs. Revised Feb 2025. arXiv 2406.08731.
- **20.77%** Misinterpretation share of 333 bugs. Mar 2024. arXiv 2403.08937, Table 2.
- **15.27%** Missing Corner Case share. Same source.
- **68.5%** general-logic share of 492 snippets. 2025. arXiv 2503.06327.
- **10.83 vs 6.45** issues per PR, AI vs human. 17 Dec 2025. CodeRabbit (vendor).
- **About 8x** excessive I/O in AI PRs. 17 Dec 2025. CodeRabbit (vendor).
- **8x** duplicated 5+ line blocks in 2024. 20 Feb 2025. GitClear via DevClass (vendor).
- **42.55%** examples runnable without docs. 10 Apr 2026. arXiv 2604.09515.
- **75%** AI comments rated useful. 12 Aug 2025. Uber.
- **243x** database load from 5 layers x 3 retries. 5 Dec 2019. AWS.
- **24 hours** minimum key age before pruning (API v1). Undated. Stripe.

## 3. Trade-offs

- Retries raise success on flaky calls but multiply load. Pair them with timeouts, jitter and a retry budget.
- Idempotency keys block double charges. They need storage and a lookup on each write. Expired keys let a late retry run again.
- Locks stop races but cut throughput and can deadlock (general knowledge).
- AI review finds more issues. The numbers come from vendors.

## 4. Common interview probes and wrong answers

- "Is this POST safe to retry?" Wrong: "Yes." Right: only with an idempotency key or unique constraint.
- "Fix this check-then-update." Wrong: "Add a sleep." Right: conditional UPDATE, row lock, or version check.
- "Why does this list page run 500 queries?" Wrong: "Add servers." Right: batch or join the related rows.
- "Store order times how?" Wrong: "Server local time." Right: store UTC, convert at display.

Answers reflect general practice, not a fetched source.

## 5. Real-world examples

- Uber uReview, AI review at scale: https://www.uber.com/blog/ureview/
- AWS retry amplification: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
- No public incident report found that names an AI-written backend bug. UNVERIFIED.

## 6. Animation ideas

1. **Retry multiplier**
   1. One request leaves a client.
   2. It enters five stacked layers. Each shows a "x3" badge.
   3. A database counter ticks 1, 3, 9, 27, 81, 243.
   4. Swap fixed retries for jittered dots spread over time. The peak drops.
   5. A token bucket drains. When empty, retries stop.
2. **Lost update**
   1. Two workers read balance 100.
   2. Each subtracts 80 in memory.
   3. Worker A writes 20. Worker B writes 20 and overwrites A.
   4. The ledger shows 20, not a rejection.
   5. Toggle "row lock": B waits, re-reads 20, and rejects.

## 7. Diagnose puzzles (illustrative, not real incidents)

1. **UPI refund.** A refund call times out. The client retries three times. The customer gets three refunds. Root cause: POST with no idempotency key. Fix: a client key per refund.
2. **Order page.** 500 orders take 4 seconds. The DB log shows 501 queries. Root cause: AI-written loop runs one item query per order. Fix: one batched query.
3. **Wallet.** Two ₹80 debits from a ₹100 wallet both succeed. Root cause: read, subtract in code, write back, no lock. Fix: `UPDATE ... WHERE balance >= 80` and check rows affected.

## 8. Sources fetched (2026-12-02)

- https://arxiv.org/html/2406.08731v3
- https://arxiv.org/html/2403.08937
- https://arxiv.org/html/2512.05239v1
- https://arxiv.org/html/2503.06327v3
- https://arxiv.org/abs/2604.09515
- https://arxiv.org/abs/2406.09834
- https://www.coderabbit.ai/blog/state-of-ai-vs-human-code-generation-report
- https://www.devclass.com/ai-ml/2025/02/20/ai-is-eroding-code-quality-states-new-in-depth-report/1626250
- https://www.uber.com/blog/ureview/
- https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
- https://docs.stripe.com/api/idempotent_requests

Failed: gitclear.com and thenewstack.io (403). Unreadable PDFs: arXiv 2508.14727, EMSE 2026.
