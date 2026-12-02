# Backend track expansion: plan

Status: done 2026-12-02. All 15 lessons written and verified. Decisions taken: placement A (after `10-advanced`), new lessons only (no back-link edits to existing lessons yet), two new track parts ("Data and services" = 14+15, "Running systems" = 16+17). Incidents used: CrowdStrike 2024 (deploy-strategies), Knight Capital 2012 (feature-flags), Facebook 2021 (config-changes). Capital One dropped (primary sources do not confirm SSRF). Open follow-up: back-links from existing case studies (section 2, item 2).

This plan adds 4 concept modules and 15 lessons to the backend track. Module 13 is taken by "Building Systems with AI" (see `design/M13_BUILDING_WITH_AI.md`), so these are Modules 14 to 17.

| Order | Slug (proposed) | Title | Lessons |
|---|---|---|---|
| 1 | `14-data-patterns` | Data Patterns at Scale | 3 |
| 2 | `15-services` | Service Boundaries | 3 |
| 3 | `16-security` | Security in Depth | 4 |
| 4 | `17-shipping` | Shipping Changes Safely | 5 |

Out of scope for this plan: multi-region and disaster recovery, compliance and privacy, testing distributed systems, and new case studies.

## 1. Before you start

Read these first:
- `design/NEXT_LESSONS.md`. It defines the lesson contract, style rules, quiz rules, visual contract, verification, and definition of done. Every rule there applies here.
- `design/DIAGRAMS.md`. It defines the diagram rules.
- `src/lib/syllabus.ts`. It is the single source of truth for lesson ids and order.

House rules that matter most for these modules:
- Indian reader first. Use Indian examples (UPI, IRCTC, Swiggy-style, Zerodha-style) and rupees where an example fits. Never state a company claim without a fetched source.
- Numbers policy. No arithmetic, no `Ballpark`, no compute questions. None of these 15 lessons is a number lesson.
- No level tags (`[mid]` and similar) in lesson text.
- Define every term in plain words at first use, in every lesson.
- Incidents: use each public incident in one lesson only. Check the list in `NEXT_LESSONS.md` section 3, item 6b, before you pick one. Use only a primary postmortem.

## 2. Decisions to make before writing

1. **Placement and numbering.** These modules teach concepts. They belong before the case studies (`11-breakdowns`) in the reading order. Options:
   - A. Insert them in the `syllabus` array after `10-advanced`, and keep slugs `14-` to `17-`. Lesson ids stay stable. The displayed module number is the array index (`buildSyllabus` in `syllabus.ts`), so the slug prefix will not match the displayed number. `tracks.ts` part `modules` lists use indexes too and must be shifted.
   - B. Append them after `13-building-with-ai`. The order is simple. Readers meet case studies before these concepts.
   - C. Renumber `11-breakdowns`, `12-in-the-wild` and `13-building-with-ai`. This changes ids and breaks links and stored progress (`sd-cards` in localStorage). Avoid this.
   - Recommendation: A.
2. **Case study back-links.** Some existing case studies would benefit from a link to the new lessons (for example, `payment-system` to event sourcing, `metrics-monitoring` to analytics storage). Decide if writers may edit existing lessons or only add new ones.
3. **Track home "parts".** `src/lib/tracks.ts` groups modules into parts. Decide which part each new module joins, or add a new part (for example "Running Systems" for modules 15 and 16).

## 3. Module 14: Data Patterns at Scale

Gap: no lesson teaches event sourcing, CQRS, analytics storage, or batch jobs. Lessons today touch outbox and sagas (`06-async/cdc`, `09-patterns/multi-step`). They do not teach these four ideas.

### 14.1 `event-sourcing-cqrs`: Event Sourcing and CQRS
- requires: `06-async/pubsub-logs`, `06-async/cdc`, `04-data/transactions`
- Problem: a wallet shows a balance of ₹0, and support cannot say how it got there. The table keeps only the current value.
- Ideas to teach:
  - Event sourcing: store every change as an event. Current state is the result of replaying the events in order.
  - Snapshots, so replay does not start from event 1 every time.
  - CQRS (Command Query Responsibility Segregation): one model takes writes, and separate read models serve queries.
  - Projections: consumers that build read models from the event log.
  - The read side lags the write side. Read-your-own-writes needs extra work. Link `04-data/consistency-models`.
  - Event schema changes over time. Old events never change, so readers must handle old shapes (upcasting).
  - When not to use it: simple CRUD, with no audit or replay need.
- Visual: step animation. Events append to a ledger. A projection replays them into a balance. A second projection builds a "monthly spend" view from the same log.
- Prove it: Diagnose. After a deploy, the read model shows old balances for 20 minutes. Cause: projection rebuild from event 1, with no snapshot.
- Trade-offs table rows: full audit trail, replay to fix bugs, many read shapes, against complexity, lag, and schema evolution cost.

### 14.2 `analytics-storage`: Analytics Storage: OLAP and Columnar Stores
- requires: `04-data/storage-engines`, `04-data/indexing`, `10-advanced/time-series`
- Problem: a "daily orders by city" dashboard query runs on the production Postgres primary. Checkout slows for everyone.
- Ideas to teach:
  - OLTP (many small reads and writes of single rows) vs OLAP (few large queries that scan many rows).
  - Row layout vs column layout. A column store reads only the columns a query needs.
  - Column data compresses well, because values in one column look alike.
  - Star schema: one fact table (events, orders) joined to dimension tables (city, product).
  - Warehouse, data lake, lakehouse. Name examples (ClickHouse, BigQuery, Snowflake, Apache Iceberg tables on object storage) only after you explain each idea.
  - Getting data there: ETL vs ELT. CDC from the primary into the warehouse. Link `06-async/cdc`.
- Visual: same table drawn as rows and as columns. Animate which disk blocks a `SUM(amount) GROUP BY city` query reads in each layout.
- Prove it: Diagnose. The dashboard query kills the primary. Which fix is right: add an index, add a read replica, or move to a column store? Explain why each partial fix fails or helps.

### 14.3 `batch-processing`: Batch Processing
- requires: `08-technologies/flink`, `08-technologies/blob-storage`, `14-data-patterns/analytics-storage`
- Problem: a nightly job computes seller payouts for a marketplace. It ran for 2 hours last year. Now it runs past the morning cut-off.
- Ideas to teach:
  - Split, process in parallel, combine. The MapReduce idea.
  - Shuffle: moving all records with the same key to the same worker. It is the expensive step.
  - Data skew: one hot key (one giant seller) makes one task run far longer than the rest.
  - Spark as the common engine today. Explain it as the same idea with data kept in memory between steps.
  - Idempotent reruns: write output to a new partition, then swap. Never append blindly. Link `03-api-design/idempotency`.
  - Backfills: rerunning old dates after a bug fix.
  - Batch vs stream. Lambda architecture vs Kappa architecture, in plain words. Link `08-technologies/flink`.
- Visual: map, shuffle, reduce animation with one skewed key that makes one reducer bar grow long.
- Prove it: Diagnose. 199 tasks finish in 3 minutes. 1 task runs for 2 hours. Cause: skew on one key. Fix: salting the key.

## 4. Module 15: Service Boundaries

Gap: no lesson asks "one service or many?" Readers meet microservices only inside case studies.

### 15.1 `monolith-to-services`: Monolith, Modular Monolith, Microservices
- requires: `00-orientation/judging-designs`, `02-networking/rpc-grpc`, `07-reliability/failure-modes`
- Problem: a 40-person team works on one codebase. Every deploy waits for every team. A bug in reports takes down checkout.
- Ideas to teach:
  - Monolith: one deployable unit. Simple, fast in-process calls, one database.
  - Modular monolith: one deployable, with strict walls between modules. Modules talk only through public interfaces.
  - Microservices: many deployables, each owned by one team. What you pay: network calls that fail, harder debugging, distributed data.
  - Conway's law: a system's shape copies the shape of the org that builds it.
  - Finding boundaries: a bounded context is a part of the business where words have one meaning ("order" in checkout vs "order" in warehouse).
  - Strangler fig migration: move one route at a time from the old system to the new one, behind a proxy. Link `08-technologies/api-gateway` (earlier in syllabus).
- Visual: same feature drawn three ways. Animate one failing module in each shape and show the blast radius.
- Prove it: Diagnose. A team split into 30 services. Now one page load makes 25 network calls and p99 latency tripled. What went wrong: boundaries drawn by technical layer, not by business area.

### 15.2 `data-ownership`: Data Ownership Across Services
- requires: `15-services/monolith-to-services`, `06-async/cdc`, `09-patterns/multi-step`
- Problem: 6 services read and write one shared `orders` table. Nobody can change a column without breaking someone.
- Ideas to teach:
  - Database per service. Only the owner writes its data.
  - The shared database anti-pattern and why it couples teams.
  - Reading other services' data three ways: call their API, keep a local copy fed by events, or use a composed read view. Cost of each.
  - Distributed joins are slow and fragile. Copy the data you need instead.
  - Keeping copies in sync: outbox plus events. Link `06-async/cdc`.
  - Cross-service writes need sagas, not one transaction. Link `09-patterns/multi-step`. Do not reteach sagas.
- Visual: shared table with many arrows, then the same system with owners and event flows.
- Prove it: Diagnose. The order service shows an old customer address. Cause: its local copy consumer was stuck on a poison message. Link `06-async/backpressure-dlq`.

### 15.3 `service-mesh`: Service Discovery and Service Mesh
- requires: `02-networking/load-balancing`, `07-reliability/circuit-breaker`, `07-reliability/observability`
- Problem: 50 services each implement retries, timeouts, TLS, and metrics in their own way, in 4 languages.
- Ideas to teach:
  - Service discovery: how a caller finds healthy instances of another service. Client-side vs server-side discovery.
  - Sidecar proxy: a small proxy that runs next to each service instance and handles its network traffic.
  - Service mesh: all sidecars plus a control plane that configures them. Name Istio and Linkerd only after the idea.
  - What the mesh gives: mTLS between services (both sides prove identity), retries, timeouts, traffic split, uniform metrics.
  - Danger: retries in the mesh plus retries in app code multiply load. Link `07-reliability/timeouts-retries`.
  - Cost: extra hop latency, extra memory per instance, one more system to run.
- Visual: request path with and without sidecars. Animate a retry storm when both layers retry.
- Prove it: Diagnose. One slow dependency causes 9x load on it. Cause: 3 app retries times 3 mesh retries.

## 5. Module 16: Security in Depth

Gap: only `03-api-design/auth` exists. It teaches who you are (authentication). Nothing teaches what you may do, tenant isolation, encryption, or common API attacks.

### 16.1 `authorization`: Authorization Models
- requires: `03-api-design/auth`, `04-data/consistency-models`
- Problem: a user changes `/orders/1041` to `/orders/1042` in the URL and sees another person's order.
- Ideas to teach:
  - Authentication vs authorization, in one paragraph, linked back to the auth lesson.
  - Check access on every object, not only at login. Name this bug BOLA (broken object level authorization) after the story.
  - RBAC (role-based access control): permissions come from roles.
  - ABAC (attribute-based access control): rules over attributes ("same branch", "during work hours").
  - ReBAC (relationship-based access control): permissions follow a graph ("editor of the folder that holds this doc"). Google Zanzibar as the known example.
  - Policy engines: rules kept outside app code. Name OPA and Cedar only after the idea.
  - Caching permission checks, and the new-enemy problem: a revoked user still sees new content because a cache or replica is stale. Zanzibar's answer is consistency tokens.
- Visual: one request through three models side by side. Animate the revoke race for the new-enemy problem.
- Prove it: Diagnose. An ex-employee still sees a new shared document for 30 seconds after removal. Cause: stale permission cache.

### 16.2 `multi-tenancy`: Multi-Tenancy and Isolation
- requires: `04-data/sharding`, `07-reliability/rate-limiting`, `08-technologies/postgresql`
- Problem: a B2B SaaS (software sold as a hosted service to companies) serves 5,000 companies. One large customer's import job slows every other customer.
- Ideas to teach:
  - Tenant: one customer organisation that shares the system with others.
  - Three isolation levels: shared tables with a `tenant_id` (pool), schema per tenant (bridge), database or stack per tenant (silo). Cost and safety of each.
  - Leak risk: one missing `WHERE tenant_id = ?` exposes another tenant's data. Postgres row-level security as a safety net.
  - Noisy neighbour: one tenant's load hurts others. Fixes: per-tenant rate limits and quotas, per-tenant queues.
  - Moving a large tenant to its own shard or silo.
  - Tenant context must travel with every request, job, and log line.
- Visual: three isolation levels drawn as apartment block, floors, separate houses (use the analogy in text first). Animate the noisy neighbour.
- Prove it: Diagnose. A background job leaks data across tenants. Cause: the job ran outside the request context, so the tenant filter was empty.

### 16.3 `encryption-and-secrets`: Encryption and Secrets
- requires: `02-networking/http-tls`, `08-technologies/blob-storage`
- Problem: a backup file of the database is found in a public bucket. Was the data readable?
- Ideas to teach:
  - Encryption in transit (TLS, already taught; one-line link) vs at rest.
  - Disk-level encryption protects against stolen disks, not against a stolen database password.
  - Envelope encryption: a data key encrypts the data, and a master key in a KMS (key management service) encrypts the data key.
  - Key rotation without rewriting all data.
  - Field-level encryption for the most sensitive columns (Aadhaar number, card data).
  - Crypto-shredding: delete a user's key to make their data unreadable everywhere, backups included.
  - Secrets management: never in git or images. A secrets manager with short-lived credentials and audit logs.
- Visual: envelope encryption as a locked box inside a locked box. Animate a key rotation.
- Prove it: Diagnose. An API key leaks through a public repo. Which controls would have limited damage: short-lived credentials, scoped permissions, secret scanning.

### 16.4 `api-threats`: Common API Attacks and Defences
- requires: `03-api-design/rest`, `07-reliability/rate-limiting`, `16-security/authorization`
- Problem: a webhook endpoint accepts any request that claims to be from the payment gateway. An attacker marks unpaid orders as paid.
- Ideas to teach (one short story each):
  - Webhook spoofing. Fix: verify an HMAC signature (a code made from the body plus a shared secret) and a timestamp.
  - Mass assignment: the API copies every JSON field into the database, including `is_admin`. Fix: allow-list fields.
  - Injection (SQL and others). Fix: parameterised queries.
  - SSRF (server-side request forgery): the server fetches a URL the user gave, and the attacker points it at an internal address such as the cloud metadata service. Fix: allow-lists, block internal ranges, use metadata service v2-style tokens.
  - Unbounded resource use: huge page sizes, huge uploads, expensive queries. Link `03-api-design/pagination` and rate limiting.
  - The OWASP API Security Top 10 as a checklist. Name it in Further reading only, per style rules.
- Real incident candidate: Capital One 2019 (SSRF). Use only if a primary source exists and confirms the details. Check that no other lesson uses it.
- Prove it: Diagnose. A "fetch preview of this link" feature leaks cloud credentials. Cause: SSRF to the metadata endpoint.

## 6. Module 17: Shipping Changes Safely

Gap: no lesson covers how code, config, and schema changes reach production. This is the largest gap. Many real outages come from changes, not from load.

### 17.1 `deploy-strategies`: Deploy Strategies
- requires: `02-networking/load-balancing`, `07-reliability/observability`
- Problem: a new version goes to all servers at once. It has a bug. Every user sees errors until a rollback finishes 25 minutes later.
- Ideas to teach:
  - Rolling deploy: replace servers a few at a time.
  - Blue-green: two full environments. Switch traffic at once. Rollback is a switch back.
  - Canary: send a small share of traffic to the new version first. Compare its error rate and latency with the old version.
  - Automated rollback driven by SLO metrics. Link `07-reliability/observability`.
  - Bake time: wait between stages so slow failures show up.
  - Backward compatibility: old and new versions run at the same time during every deploy. Both must work with the same database and the same messages.
- Real incident candidate: CrowdStrike July 2024 (content update sent to all hosts at once). Primary source: CrowdStrike's own post-incident review. Verify before use.
- Visual: three strategies as traffic bars over time. Animate a canary catching a bad version at 5% traffic.
- Prove it: Diagnose. The canary looked healthy, then full rollout failed. Cause: the canary got only internal traffic, so it never hit the failing code path.

### 17.2 `feature-flags`: Feature Flags
- requires: `17-shipping/deploy-strategies`, `04-data/consistent-hashing`
- Problem: a big feature is half done. The team keeps a long-lived branch, and merging it takes a week of conflict fixes.
- Ideas to teach:
  - Deploy is not release. Ship code turned off, then turn it on.
  - Flag types: release flag, kill switch, experiment flag, permission flag.
  - Percentage rollout with stable bucketing: hash the user id so a user stays in the same group. Link consistent hashing.
  - How flags reach servers: polled config, streamed updates, local evaluation.
  - Flag debt: old flags nobody removes. Dead code paths that can wake up.
- Real incident candidate: Knight Capital 2012 (an old flag reused, which woke dead code on one server). Primary source: the SEC order. Verify before use.
- Visual: one codebase, two user groups, a dial moving from 1% to 100%.
- Prove it: Diagnose. Users flip between old and new UI on every refresh. Cause: bucketing by request id, not by user id.

### 17.3 `schema-migrations`: Zero-Downtime Schema Migrations
- requires: `08-technologies/postgresql`, `04-data/indexing`, `17-shipping/deploy-strategies`
- Problem: `ALTER TABLE orders ADD COLUMN ... DEFAULT ...` on a large table, or `CREATE INDEX` without the concurrent option. Writes queue up behind a lock. Checkout stops.
- Ideas to teach:
  - Why some schema changes take a lock that blocks all reads and writes. Keep it at the idea level. Check current Postgres behaviour against the docs before you name specific statements.
  - Lock queues: a waiting migration blocks every query behind it. Set a lock timeout.
  - Expand/contract: add the new shape, write to both, backfill, switch reads, stop old writes, then remove the old shape. Each step is a separate deploy.
  - Backfill in small batches, with pauses, so replicas keep up. Link `04-data/replication`.
  - Online schema change tools (gh-ost for MySQL, and similar). Name them only after the idea.
  - Renaming a column is a 5-step change, not one statement.
- Visual: expand/contract as a 6-step AnimFrame, with old and new app versions both running.
- Prove it: Diagnose. A "harmless" index creation took the site down. Cause: a non-concurrent index build locked writes.

### 17.4 `config-changes`: Configuration as a Deploy
- requires: `17-shipping/feature-flags`, `08-technologies/zookeeper`
- Problem: someone changes one timeout value in a shared config file. It goes to every region at once. All services restart in a loop.
- Ideas to teach:
  - Config changes are code changes. They cause many large outages.
  - Static config (read at startup) vs dynamic config (pushed at runtime).
  - Validate config before push: schema checks, and a test that loads it.
  - Roll config out in stages, the same way you roll out code: canary, bake time, automatic rollback.
  - Last-known-good: if new config fails to load, keep running on the old config.
  - Where config lives: a config service backed by a coordination store. Link `08-technologies/zookeeper`.
- Real incident candidate: Facebook October 2021 (a configuration change withdrew network routes). Primary source: Facebook engineering blog. Verify. Do not reuse an incident already used by `dns`.
- Visual: one config file fanning out to regions. Animate a staged rollout stopped at the first region.
- Prove it: Diagnose. Every instance crashes on boot after a config push. Missing control: validation, plus last-known-good fallback.

### 17.5 `containers-orchestration`: Containers and Orchestration
- requires: `01-one-machine/request-journey`, `02-networking/load-balancing`, `07-reliability/failure-modes`
- Problem: "It works on my machine." Then: who restarts a crashed process at 3 a.m., and who adds servers on IPL final night?
- Ideas to teach:
  - Container: a packaged app plus its libraries, run as an isolated process. Contrast with a virtual machine.
  - Image vs running container.
  - Orchestrator: software that decides where containers run and keeps the right number running. Kubernetes as the common one.
  - Kubernetes words a design interview uses: pod, deployment, service, autoscaler. Define each in one plain sentence.
  - Health probes. A readiness probe says "send me traffic". A liveness probe says "restart me". Mixing them up causes outages.
  - Autoscaling on CPU vs on queue depth. Link `06-async/queues`.
  - Scope: concepts only. No YAML, no cluster operations.
- Visual: scheduler placing pods on nodes. Animate a node failure and pods moving.
- Prove it: Diagnose. The database got slow, and then every app pod restarted, so the outage grew. Cause: the liveness probe checked the database.

## 7. Work order

1. Settle the decisions in section 2.
2. Add all 4 modules to `src/lib/syllabus.ts`, so `requires` checks pass for parallel writers.
3. Write Module 17 first. It is the largest gap.
4. Then Module 16, Module 15, and Module 14.
5. Within a module, write lessons in the listed order. Later lessons `require` earlier ones.

Lessons inside one module can be written in parallel. The syllabus check reads `syllabus.ts`, not files. After a parallel batch, fix plain-text "lesson N.M" mentions into links.

## 8. Pipeline

Same pipeline as earlier modules (see `NEXT_LESSONS.md` section 5):
1. Research. One Haiku agent per module. Each agent fetches 2 to 4 primary sources per lesson and writes notes with URLs. Priority sources: Postgres docs (migrations, row-level security), Google Zanzibar paper, OWASP API Security Top 10, Kubernetes docs (probes), Martin Fowler's articles (strangler fig, event sourcing, feature toggles), primary incident postmortems.
2. Write. One Sonnet writer per 2 to 3 lessons, with a shared brief that points to `NEXT_LESSONS.md` and this file. Prefix components per module: `Data*`, `Svc*`, `Sec*`, `Ship*`.
3. Check. The orchestrator checks incident facts against the primary source and runs the verification steps in `NEXT_LESSONS.md` section 6: `astro check`, `python3 scripts/quiz-audit.py --strict`, a scratch build, and a page sweep at 1280 px and 390 px.
4. Do not tell writers to commit.

## 9. Definition of done

- All 15 lessons exist and are in `syllabus.ts`.
- Each lesson meets the contract in `NEXT_LESSONS.md` section 3, including one `Diagnose`.
- Each incident is from a primary source and appears in one lesson only. Add each one to the incident list in `NEXT_LESSONS.md`.
- Build, check, quiz audit, and sweep pass.
- `NEXT_LESSONS.md` status table lists the new modules.
