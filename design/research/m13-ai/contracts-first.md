# Fact sheet: Contracts first

Lesson slug: `contracts-first`. Research date: 2026-12-02. UNVERIFIED = search snippet only, or fetch failed.

## 1. Core facts

- **Spec-driven development (SDD)** means writing the spec before the code. Birgitta Böckeler (martinfowler.com, 2025-10-15) defines three levels: spec-first, spec-anchored, spec-as-source. https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html
- **Kiro** runs Requirements, Design, Tasks, one file each (`requirements.md`, `design.md`, `tasks.md`). Böckeler calls it "mostly spec-first" and says its criteria are GIVEN/WHEN/THEN. Kiro's current docs show EARS (below). Check the live docs before the lesson names one format. https://kiro.dev/docs/specs/
- **EARS** (Easy Approach to Requirements Syntax) [mid]: a sentence template. Kiro's example: "WHEN [condition/event] THE SYSTEM SHALL [expected behavior]." Kiro says criteria must be testable before design starts. https://kiro.dev/docs/specs/feature-specs/requirements-first/
- **spec-kit** (GitHub, MIT license) runs Constitution, Specify, Plan, Tasks, Implement, Converge. Its blog says "Specs become the shared source of truth." https://github.com/github/spec-kit and https://blog.github.com/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/
- **Tessl** (private beta) is the only tool Böckeler says aims at spec-as-source. Regenerating from one spec gave varying results.
- **Böckeler's cautions:** Kiro turned a small bug into four user stories. spec-kit produced so much markdown that she wrote: "I'd rather review code than all these markdown files." Agents ignored instructions and "regenerated existing classes as new ones, creating duplicates."
- **OpenAPI** is "an open standard for describing your APIs." API-first means the "interface is designed without writing a stitch of implementation code." https://www.openapis.org/what-is-openapi
- **Constraint rules (PostgreSQL 19 docs):** a CHECK passes when the expression is "true or the null value." A foreign key need not hold if any referencing column is NULL. https://www.postgresql.org/docs/current/ddl-constraints.html
- **Idempotency key** [mid]: a client-made ID for one operation. The server stores it and returns the cached result on a repeat. Stripe's post covers lost responses, partial failures, and retries with backoff plus jitter. https://stripe.com/blog/idempotency
- **Failure-case list:** timeout, retry, duplicate, partial failure. Write each one into the contract before the agent codes.

## 2. Numbers that matter

- Kiro, small bug: four user stories, 16 acceptance criteria (Böckeler, 2025-10-15).
- Stripe SDK extensibility work (Mike North, 2026-08-28): about 20 ESLint rules; prototype in about 2 days versus an estimated 2 to 3 weeks; feedback same day versus 2 to 3 days. https://stripe.dev/blog/ai-didnt-write-our-sdk-it-changed-how-we-built-it
- Stripe API (2026-06-15): SDKs in seven languages across three release channels; OpenAPI used since 2016; first OpenAPI-generated SDK (stripe-java 8.0) in 2019. https://stripe.dev/blog/how-api-changes-flow-into-stripes-developer-products
- Stripe idempotency and Postgres docs: no figures.

## 3. Trade-offs

- Contracts catch drift between services and agents. Cost: review load (Böckeler's point).
- DB constraints hold no matter what the app code does. But CHECK passes NULL, so pair it with NOT NULL.
- Cross-row rules need EXCLUDE or other tools (Postgres lists EXCLUDE for this).
- Spec-as-source regenerates non-identically. Keep code as the reviewed artifact.
- Stripe: new metadata cannot be backfilled into older API versions.
- Heavy specs for small tasks: Böckeler called it "a sledgehammer to crack a nut."

## 4. Common interview probes and wrong answers

- *"Why UNIQUE in the DB if the app checks first?"* Wrong: "The check is enough." Right: two requests can pass a check at once (reasoning, not sourced). UNIQUE is the final guard.
- *"Does CHECK (amount > 0) reject NULL?"* Wrong: "Yes." Right: no. NULL passes. Add NOT NULL.
- *"What is an idempotency key?"* Wrong: "A server-generated token." Right: the client makes it. The server replays the cached result.
- *"Spec first or code first?"* Wrong: "Always a full spec." Right: depends on problem size and clarity (Böckeler).

## 5. Real-world examples

- **Stripe, 2026-06-15:** v1 (Ruby DSL) and v2 (protobuf DSL) both generate OpenAPI, which drives SDKs, CLI, and docs. https://stripe.dev/blog/how-api-changes-flow-into-stripes-developer-products
- **Stripe, 2026-08-28:** "Specs as contracts": each rule spec states what it catches and misses, severity, and auto-fix. https://stripe.dev/blog/ai-didnt-write-our-sdk-it-changed-how-we-built-it
- **Stripe, 2017-02-22:** idempotency keys for payment retries. https://stripe.com/blog/idempotency

## 6. Animation ideas

**A. A constraint catches the agent's bug**
1. Show table `orders` and AI insert code with `amount = -5`.
2. The insert succeeds. The row glows red.
3. Add `CHECK (amount > 0)`. The same insert fails with an error bubble.
4. Insert `amount = NULL`. It passes. Label: "CHECK accepts NULL."
5. Add `NOT NULL`. The NULL insert fails.
6. Add `UNIQUE (order_id)`. A retried insert fails. The second row stays grey.

**B. Retry with an idempotency key**
1. Client sends POST with key K1. Server stores K1 as "in progress."
2. The response is lost. The client clock shows a timeout.
3. Client retries with K1 after a jittered backoff delay.
4. Server finds K1 done and returns the cached response.
5. Ledger count stays at 1.
6. A new request with K2 creates row 2.

## 7. Diagnose puzzles

- **Incident:** a refund call timed out. The client retried. Two refunds were issued. The handler had no idempotency key and no UNIQUE on `refund_request_id`. **Root cause:** the contract never listed "duplicate on retry" as a failure case, so nothing enforced it. **Fix:** add the key and the UNIQUE constraint.
- **Incident:** the table has `CHECK (balance >= 0)`, yet payout jobs skip some accounts. Those rows hold `balance = NULL`. **Root cause:** CHECK passes NULL. **Fix:** add NOT NULL.

## 8. Sources

Fetched and confirmed: every URL cited above.

Failed or UNVERIFIED: kiro.dev/docs/specs/concepts (404; EARS template taken from the requirements-first page); Augment and dev.to contract-testing guides and arXiv 2510.19274 (search snippets only).
