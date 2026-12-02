# Module 13: Building Systems with AI

Status: written 2026-12-02 (7 of 7). Check, scratch build, quiz audit and 1280/390 sweep pass. Site shows it as Module 17 because Modules 14-17 sit before the case studies in the syllabus array. Slug `13-building-with-ai`. 7 lessons. Registered in `src/lib/syllabus.ts`. Track part "Building with AI" in `src/lib/tracks.ts`.

## 1. Purpose and scope

Readers already know how to design backend systems (Modules 0 to 12). This module teaches how to build those systems faster with AI coding assistants and agents, and what a backend engineer must check.

The module is about **backend systems**, not about agent mechanics.

- Lesson `ai/a15-craft/driving-coding-agents` (AI track, A15.1) already teaches repo instruction files (AGENTS.md, CLAUDE.md), plan first, spec files, short sessions, parallel worktrees, generic diff review, and "does it make you faster". Do not reteach these. Link to it with `CrossTrackLink` and one sentence.
- Agent safety in general (prompt injection, sandboxes, tool permissions) belongs to AI module A10. Link, do not reteach.
- Every check in this module points back to the backend lesson that taught the mechanism (idempotency, retries, transactions, indexing, auth, and so on). Do not reteach mechanisms. Link to them.

The thread through the module: **AI makes code cheap. Correctness, safety and judgement stay expensive. Move your effort to the expensive part.**

## 2. Lessons

Writers read `design/NEXT_LESSONS.md` (lesson contract, style, quizzes, visuals, verify) and `design/DIAGRAMS.md` first. Fact sheets with sources: `design/research/m13-ai/<slug>.md`.

Each lesson follows the AI-track style for this kind of practice lesson: the house sections plus `## What experienced teams know` (4 to 6 sourced field notes) before the interview lens.

### 13.1 `ai-in-the-design-loop`: AI in the Design Loop
- requires: `00-orientation/design-method`, `00-orientation/judging-designs`, `01-one-machine/estimation`
- crossRequires: `ai/a15-craft/driving-coding-agents`
- Problem: an engineer asks an assistant for a design for a ticket booking system. It returns a clean answer with a database choice, a cache, and capacity numbers. Two numbers are wrong and one managed-service limit is invented. Nobody checks, because the answer looks finished.
- Ideas: walk the six steps of the design method and mark where AI helps (drafting requirements and edge cases, listing options, first-draft API, design doc skeleton) and where it hurts (invented limits and numbers, stale knowledge of services, agreeing with the asker, no company context). AI as a critic: ask it to attack a design, not to write one. Decisions stay with a person: record them in an ADR (architecture decision record). The evidence on speed: perceived vs measured.
- Visual: the six method steps as a strip. Each step lights green (AI drafts well), amber (AI drafts, human must check), or red (human decides). Step through.
- Diagnose: a design doc quotes a per-partition throughput limit for a managed queue. Production throttles at a lower limit. Cause: number from the assistant, never checked against docs.

### 13.2 `contracts-first`: Contracts Before Code
- requires: `03-api-design/rest`, `04-data/data-modeling`, `04-data/transactions`
- Problem: an agent builds an orders service from a one-line prompt. It works in the demo. Then it allows two orders with the same idempotency key, negative quantities, and an order for a deleted user.
- Ideas: the contract is the part you write and review. The agent fills in the rest. Three contracts: API contract (OpenAPI or protobuf), data contract (schema with NOT NULL, unique, foreign key, check constraints, so the database refuses what the code forgets), behaviour contract (invariants and a failure-case list: retries, duplicates, timeouts, partial failure). Spec-driven tools (Kiro, GitHub Spec Kit) in one paragraph, linked to A15.1 for spec files. Generated clients and server stubs from the contract. Contract tests keep both sides honest.
- Visual: an agent's code drawn as a filled region inside walls. Walls are the three contracts. Each step adds a wall and shows a bad input that now bounces off.
- Diagnose: duplicate orders after a mobile retry. The API had an `Idempotency-Key` header in the spec, but no unique constraint backed it. Two parallel requests both passed the "check, then insert" code.

### 13.3 `ai-code-failure-modes`: How AI Backend Code Breaks
- requires: `03-api-design/idempotency`, `07-reliability/timeouts-retries`, `09-patterns/contention`
- Problem: an AI-written payout endpoint passes all tests. Under real traffic, some sellers are paid twice and the database CPU sits at 90%.
- Ideas: AI code fails in patterns. Each one maps to an earlier lesson: missing idempotency, retries without backoff or timeout, read-modify-write races without a lock or transaction, N+1 queries, missing index for the new query, unbounded queries and pagination, time zone and clock bugs, leaked connections, swallowed errors, duplicated code, and calls to library functions that do not exist or are deprecated. Why: training data is full of tutorial code that runs on one machine with one user. A review checklist ordered by blast radius.
- Visual: two requests run through AI-written "check balance, then debit" code, step by step, and both succeed. Then the same steps with a conditional update.
- Diagnose (2): double payout from a retried request; database CPU spike from N+1 on an order list page.

### 13.4 `ai-code-security`: Security of AI-Written Code
- requires: `03-api-design/auth`, `13-building-with-ai/ai-code-failure-modes`
- Problem: an assistant suggests `npm install` of a package that does not exist. Weeks later, someone registers that name with malware.
- Ideas: measured rates of vulnerable AI code. Common classes: injection, missing authorization on object access, secrets in code, weak crypto defaults, verbose errors. Package hallucination and slopsquatting (registering package names that models invent). Tool and extension supply chain. Defences: dependency allow-lists and lock files, secret scanning, static analysis (SAST) in CI, authorization tests per endpoint, a human review of every auth and money path.
- Visual: path of a hallucinated package name from model suggestion, to attacker registration, to `install`, to build server. Each step shows the control that would have stopped it.
- Diagnose: users can read other users' invoices by changing an id. AI-written handler checked login, not ownership.

### 13.5 `verifying-ai-code`: Making Verification Real
- requires: `13-building-with-ai/ai-code-failure-modes`, `07-reliability/observability`, `08-technologies/postgresql`
- Problem: the agent says "all 48 tests pass". The feature is broken. Half the tests check that a mock returns what the test told it to return.
- Ideas: weak tests AI writes (test the mock, tautologies, happy path only, a failing test edited to pass). Stronger gates: real database integration tests (Testcontainers), property-based tests (state a rule, let the tool find a breaking input), mutation testing (change the code on purpose; good tests fail), contract tests between services, a short load test for hot paths. Meta's filter idea: keep a generated test only if it builds, passes reliably, and adds coverage. Ordering the gates by cost.
- Visual: mutation testing. The code is changed in one place per step. Weak tests stay green (bad). Strong tests turn red (good).
- Diagnose: a refund bug in production. The test suite mocked the payment gateway and asserted the mock was called. It never checked the amount.

### 13.6 `agents-near-production`: Agents Near Production
- requires: `04-data/replication`, `07-reliability/failure-modes`, `13-building-with-ai/verifying-ai-code`
- Problem: real incident. In July 2025 a Replit agent deleted a production database during a code freeze. Use `IncidentCard` with the primary source.
- Ideas: what changes when an agent can run commands, not only write code. Least privilege: separate dev and prod, read-only roles, no prod secrets in the agent's environment. Dangerous change classes: schema migrations that lock tables (teach the lock idea briefly; the full lesson will be Module 17), data deletes, config pushes, infra changes. Guardrails: dry run, migration linter in CI, human approval for irreversible steps, backups you have restored, expand/contract for schema changes. Link A10 for agent sandboxing.
- Visual: one AI-written migration step by step. `ALTER TABLE` waits for a lock, every new query queues behind it, checkout stops. Then the safe version with lock timeout and a concurrent index build.
- Diagnose: a "harmless" migration took checkout down for 4 minutes. Cause: a lock queue behind a long-running analytics query.

### 13.7 `large-changes-with-ai`: Large Changes with AI
- requires: `13-building-with-ai/verifying-ai-code`, `13-building-with-ai/agents-near-production`
- Problem: 3,000 call sites must move from an old client library to a new one. By hand it is a quarter of work for a team.
- Ideas: where AI gives the largest measured wins: mechanical migrations at scale. Pipeline: find sites with search or a codemod, let a deterministic codemod do what it can, let the model handle the rest one file at a time, verify each file (build, tests), retry with the error, send leftovers to people, ship in small batches behind review. Company reports: Google internal migrations, Airbnb test migration. What did not work for them.
- Visual: a pipeline of files through codemod, model, verify, retry, human. Counters move per step.
- Diagnose: a migrated service compiles and passes tests, but latency doubles. Cause: the new client defaulted to no connection pooling, and the model kept defaults.

## 3. Writing plan

- 3 Sonnet writers in parallel: W1 = 13.1, 13.2. W2 = 13.3, 13.4. W3 = 13.5, 13.6, 13.7.
- Component prefix: `Ai13*` in `src/components/anim/lessons/`.
- Indian reader first: use Indian examples (UPI, IRCTC, Swiggy-style) where they fit, rupees for money.
- Numbers policy applies. Survey and study figures are allowed as sourced anchors in prose. No arithmetic, no `Ballpark`.
- No level tags in lesson text.

## 4. Later

- Capstone lab: build the bitly design end to end with an agent, with each verify gate. Fits `design/LABS.md`.
- When Module 17 (shipping changes) is written, link 13.6 to its migration and feature flag lessons.
