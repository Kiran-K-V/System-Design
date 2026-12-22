# Animation checklist

Lesson sections where a smooth animation would teach the most. Created 2026-12-22.

The picks come from lesson text, headings and animation captions. Nobody has watched the current animations again for this list. Look at the current visual before you replace it.

**Type**

- **Live**: a running simulation with guided scenes and free play. Use [SimPlayer.tsx](src/components/anim/SimPlayer.tsx). `RaftLive` and `RetryLive` are the examples to follow.
- **Step**: a step-through with smooth motion between steps. Use [AnimFrame.tsx](src/components/anim/AnimFrame.tsx).

## Start here

Build these four first. Tick them in the track lists below.

1. TCP congestion control (Backend)
2. Prefix cache tree (AI)
3. Flink watermarks (Backend)
4. Voice barge-in (AI)

## Backend track

### Build first

- [x] **TCP congestion control** (Live). [IP, TCP and UDP](src/content/lessons/02-networking/ip-tcp-udp.mdx), "Idea 4: do not flood the receiver or the network"
  - Now: no visual.
  - Show: segments go out and ACKs return. The window doubles each round trip. The router queue overflows, a segment drops, and the window shrinks.
- [x] **Event time and watermarks** (Live). [Flink](src/content/lessons/08-technologies/flink.mdx), "Event time and watermarks"
  - Now: no visual in this section. `FlinkWindows` covers the next one.
  - Show: events arrive out of order and drop into time windows. The watermark moves forward and closes each window. A late event misses its window.
- [x] **Circuit breaker and load shedding** (Live). [Circuit breaker](src/content/lessons/07-reliability/circuit-breaker.mdx), "The mechanism: a circuit breaker" and "Load shedding"
  - Now: `RelBreakerWalk` steps through the breaker. Load shedding has no visual.
  - Show: failures build up and the breaker opens. It waits, then lets one probe through. The reader breaks and heals the dependency. In a second scene, an overloaded server refuses low-priority calls early.
- [x] **Clocks lie** (Live). [IDs and time](src/content/lessons/10-advanced/ids-and-time.mdx), "Clocks lie"
  - Now: a table.
  - Show: two clocks drift apart. B writes after A, but A has the later stamp. Last write wins keeps A, and the newer write disappears.
- [x] **Consumer group rebalance** (Live). [Pub/sub and logs](src/content/lessons/06-async/pubsub-logs.mdx), "Consumer groups: sharing the reading"
  - Now: `PubsubGroupLayers` (3D) and `AsyncGroupWalk`.
  - Show: messages stream through partitions. A consumer dies and its partitions move to the others. Lag grows, then drains.
  - Avoid: a consumer-count slider. `AsyncGroupLab` was removed for that reason.
- [x] **Autoscaling lag** (Live). [Containers and orchestration](src/content/lessons/17-shipping/containers-orchestration.mdx), "Autoscaling"
  - Now: no visual.
  - Show: a spike arrives. New pods start slowly while the queue grows. With slow partner calls, CPU stays low and the CPU signal adds nothing. Queue depth reacts.

### Build next

- [ ] **HyperLogLog** (Step). [Big data structures](src/content/lessons/10-advanced/big-data-structures.mdx), "HyperLogLog: how many unique items?"
  - Now: a table.
  - Show: an item becomes bits. The first bits pick a register, and the leading zeros set its height. A repeated item changes nothing.
- [ ] **Count-Min Sketch** (Step). [Big data structures](src/content/lessons/10-advanced/big-data-structures.mdx), "Count-Min Sketch: how often?"
  - Now: a table.
  - Show: each item drops into one counter per row. Collisions inflate some counters. The query takes the minimum.
- [ ] **VACUUM and dead rows** (Step). [PostgreSQL](src/content/lessons/08-technologies/postgresql.mdx), "VACUUM cleans up dead versions"
  - Now: no visual in this section. `PgMvcc` covers the one before it.
  - Show: updates leave dead rows and VACUUM clears them. One old open transaction blocks the cleanup, and the table grows.
- [ ] **IVF search** (Step). [Vector databases](src/content/lessons/10-advanced/vector-databases.mdx), "IVF: look only in the nearest buckets"
  - Now: no visual.
  - Show: points form clusters. A query near a border searches one cluster and misses its true neighbor. A second probe finds it.

## AI track

### Build first

- [x] **Prefix cache tree** (Live). [Serving engines](src/content/lessons/ai/e3-inference-deep/serving-engines.mdx), "SGLang"
  - Built: `PrefixLive`.
  - Show: requests arrive as token strips. A shared prefix follows a branch that exists and skips that work. New tokens grow a new branch. When memory is full, old branches go.
  - Reuse: link to it from [Prompt caching](src/content/lessons/ai/a2-inference-cost/prompt-caching.mdx), which has no visual.
- [x] **Voice barge-in** (Live). [Voice agent](src/content/lessons/ai/a13-cases/voice-agent.mdx), "Deep dive 2: barge-in and the turn state machine"
  - Built: `BargeLive`. It replaced `Ai13VoiceTurn`.
  - Show: caller and agent audio move on two tracks. The reader interrupts at any moment. Playback stops, queued speech is dropped, and history keeps only what the caller heard.
  - Avoid: a silence-threshold slider. `Ai13VoiceEndpoint` was removed for that reason.
- [x] **Continuous batching** (Live). [Continuous batching](src/content/lessons/ai/e3-inference-deep/continuous-batching.mdx), "The mechanism: a scheduler that runs between iterations" and "The catch: a new prompt is a big iteration"
  - Built: `BatchLive`. It replaced `AiE3SchedLoop`.
  - Show: requests join and leave the batch at every iteration. The reader drops in a long prompt, and every other stream stalls.
  - Avoid: a load slider with throughput charts. `AiE3BatchSim` was removed for that reason.
- [x] **Expert routing and the hot expert** (Live). [Parallelism and MoE](src/content/lessons/ai/e3-inference-deep/parallelism-moe.mdx), "Expert parallelism and the all-to-all" and "When one expert is hot"
  - Built: `ExpertLive`.
  - Show: tokens fly to the GPU that holds their expert, then fly back. One expert gets most tokens, and every GPU waits for it. A copy of that expert splits the load.
  - Avoid: a slider that only changes load bars. `AiE3MoeRouter` was removed for that reason.
- [x] **Fair share and borrowing** (Live). [LLM gateway](src/content/lessons/ai/a13-cases/llm-gateway.mdx), "Fair share and burst credit"
  - Built: `FairLive`.
  - Show: three team buckets refill. A quiet team's bucket overflows, and only the overflow flows to the busy team. When the quiet team returns, it still has its full share.
  - Avoid: wait-time statistics. `Ai7BgFair` was removed for that reason.
- [x] **Provider failover** (Live). [Provider failover](src/content/lessons/ai/a9-llmops/provider-failover.mdx), "Idea 2: open the switch, probe, then ramp back"
  - Built: `FailoverLive`. It replaced `Ai9FailWalk`.
  - Show: the reader breaks the main provider. Traffic moves to the backup. Probes test the main provider, and traffic returns in stages.
  - It has its own engine, because it needs two providers and a ramp. It uses the same words and states as the backend circuit breaker.

### Build next

- [ ] **All-reduce** (Step). [Data parallelism and ZeRO](src/content/lessons/ai/e2-training/data-parallel-zero.mdx), "Question 1: how does data parallelism work?"
  - Now: no visual in this section. `AiE2ZeroWalk` covers a later one.
  - Show: each GPU holds different gradient slices. Reduce-scatter leaves each GPU with one summed slice. All-gather then gives every GPU all slices.
- [ ] **Shuffle sharding** (Step). [Agent platform](src/content/lessons/ai/a13-cases/agent-platform.mdx), "Design point: noisy neighbours and shuffle sharding"
  - Now: no visual in this section.
  - Show: a poison tenant kills every worker in a shared pool. With shuffle sharding it kills only its own set. Other tenants lose at most a few workers and retry on the rest.
- [ ] **The RLHF loop** (Step). [Preference tuning](src/content/lessons/ai/a11-finetuning/preference-tuning.mdx), "Question 3: how could a model learn from "better"?"
  - Now: no visual in this section.
  - Show: the policy writes answers and the reward model scores them. The policy moves toward high scores while a leash holds it near its start. Without the leash, it drifts to answers that only please the judge.

## Do not build

- **Consensus, retries**: `RaftLive` and `RetryLive` already cover them.
- **Reconnect storm**: it is the same idea as `RetryLive`. Link to that.
- **MapReduce**: `DataShuffleSkew` already shows map, shuffle and reduce.
- **Sliding window counter, Little's Law, compounding errors, scaling laws**: these are mostly arithmetic, so they risk failing the value test.
- **LLM rate-limit buckets, cache-friendly layout**: `Ai3LimitWalk` and `Ai4CacheWalk` already show the mechanism.

## Text that points to a missing visual

Found during this review. These are small text fixes.

- [ ] [Probabilistic components](src/content/lessons/ai/a0-orientation/probabilistic-components.mdx): "Step through an example." The lesson has no animation.
- [ ] [Embedding models](src/content/lessons/ai/a5-rag/embedding-models.mdx): "Step through the cut." The lesson has no animation.
- [ ] [Ai7DurWalk.tsx](src/components/anim/lessons/Ai7DurWalk.tsx): the last caption says "In the widget below you can move the crash." The lesson has no such widget.

## Before you tick a box

- It passes the value test in [NEXT_LESSONS.md](design/NEXT_LESSONS.md), section 4. It shows a mechanism, not a number that moves.
- A live simulation has its logic in a separate `.ts` file with a node test.
- It works in light mode, dark mode and at 390 px width.
- It respects reduced motion.
- The lesson text matches what the animation shows.
- The replaced component is deleted if nothing else uses it.
- `npx astro check` passes.
