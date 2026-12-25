// Short reading lists shown as modes on a track roadmap. Ids are lesson ids. Their order here does not matter: the roadmap uses track order.
// The gold star means "in the core list", so stars and the Core mode cannot disagree.

export interface LessonList {
  /** Used in ?list=. Holds no number, so shared links survive a change in length. */
  slug: string;
  /** Shown with the lesson count after it, e.g. "Core 40". */
  name: string;
  note: string;
  ids: string[];
}

const first = [
  '00-orientation/design-method',
  '01-one-machine/request-journey',
  '01-one-machine/throughput-vs-latency',
  '02-networking/load-balancing',
  '03-api-design/idempotency',
  '03-api-design/auth',
  '04-data/data-modeling',
  '04-data/indexing',
  '04-data/transactions',
  '04-data/sql-vs-nosql',
  '04-data/replication',
  '05-caching/why-cache',
  '06-async/queues',
  '07-reliability/timeouts-retries',
  '11-breakdowns/ticketmaster',
];

const core = [
  ...first,
  '02-networking/http-tls',
  '03-api-design/rest',
  '04-data/storage-engines',
  '04-data/sharding',
  '04-data/consistency-models',
  '05-caching/cache-strategies',
  '05-caching/invalidation-stampede',
  '06-async/pubsub-logs',
  '06-async/delivery-semantics',
  '06-async/backpressure-dlq',
  '07-reliability/failure-modes',
  '07-reliability/rate-limiting',
  '07-reliability/observability',
  '08-technologies/postgresql',
  '08-technologies/redis',
  '09-patterns/scaling-reads',
  '09-patterns/contention',
  '16-security/authorization',
  '16-security/api-threats',
  '17-shipping/deploy-strategies',
  '17-shipping/schema-migrations',
  '11-breakdowns/news-feed',
  '11-breakdowns/payment-system',
  '13-building-with-ai/ai-code-failure-modes',
  '13-building-with-ai/verifying-ai-code',
];

const aiCode = [
  '00-orientation/design-method',
  '03-api-design/idempotency',
  '03-api-design/auth',
  '04-data/data-modeling',
  '04-data/indexing',
  '04-data/transactions',
  '06-async/delivery-semantics',
  '07-reliability/failure-modes',
  '07-reliability/timeouts-retries',
  '07-reliability/observability',
  '08-technologies/postgresql',
  '09-patterns/contention',
  '16-security/authorization',
  '16-security/api-threats',
  '17-shipping/deploy-strategies',
  '17-shipping/schema-migrations',
  '11-breakdowns/payment-system',
  '13-building-with-ai/driving-coding-agents',
  '13-building-with-ai/ai-in-the-design-loop',
  '13-building-with-ai/contracts-first',
  '13-building-with-ai/ai-code-failure-modes',
  '13-building-with-ai/ai-code-security',
  '13-building-with-ai/verifying-ai-code',
  '13-building-with-ai/agents-near-production',
  '13-building-with-ai/large-changes-with-ai',
];

const aiFirst = [
  'ai/a0-orientation/ai-design-method',
  'ai/a0-orientation/probabilistic-components',
  'ai/a1-model-function/tokens',
  'ai/a1-model-function/embeddings',
  'ai/a1-model-function/hallucination-context',
  'ai/a3-llm-apis/api-anatomy',
  'ai/a3-llm-apis/structured-output',
  'ai/a3-llm-apis/tool-calling-protocol',
  'ai/a4-context/prompts-as-code',
  'ai/a4-context/context-budgeting',
  'ai/a5-rag/chunking-contextual',
  'ai/a6-agents/agent-loop',
  'ai/a8-evals/error-analysis',
  'ai/a10-safety/prompt-injection',
  'ai/a13-cases/support-agent',
];

const aiCore = [
  ...aiFirst,
  'ai/a0-orientation/build-buy-finetune',
  'ai/a1-model-function/sampling-decoding',
  'ai/a2-inference-cost/prefill-decode',
  'ai/a2-inference-cost/prompt-caching',
  'ai/a3-llm-apis/streaming',
  'ai/a3-llm-apis/limits-retries-idempotency',
  'ai/a3-llm-apis/cost-metering',
  'ai/a4-context/compaction',
  'ai/a5-rag/hybrid-rrf',
  'ai/a5-rag/reranking-rewriting',
  'ai/a5-rag/retrieval-permissions',
  'ai/a5-rag/rag-evaluation',
  'ai/a6-agents/workflows-vs-agents',
  'ai/a6-agents/tool-design',
  'ai/a6-agents/mcp',
  'ai/a7-agents-prod/durable-graph-runtime',
  'ai/a7-agents-prod/human-in-the-loop',
  'ai/a8-evals/eval-driven-design',
  'ai/a8-evals/golden-sets',
  'ai/a8-evals/judges',
  'ai/a8-evals/trajectory-evals',
  'ai/a9-llmops/tracing',
  'ai/a10-safety/tool-permissions',
  'ai/a13-cases/enterprise-rag',
  'ai/a13-cases/coding-agent',
];

const aiAgents = [
  'ai/a0-orientation/ai-design-method',
  'ai/a3-llm-apis/tool-calling-protocol',
  'ai/a4-context/context-budgeting',
  'ai/a4-context/compaction',
  'ai/a6-agents/agent-loop',
  'ai/a6-agents/workflows-vs-agents',
  'ai/a6-agents/agents-as-graphs',
  'ai/a6-agents/loop-patterns',
  'ai/a6-agents/tool-design',
  'ai/a6-agents/mcp',
  'ai/a6-agents/agent-memory',
  'ai/a6-agents/planning',
  'ai/a6-agents/subagents',
  'ai/a7-agents-prod/durable-graph-runtime',
  'ai/a7-agents-prod/human-in-the-loop',
  'ai/a7-agents-prod/sandboxes-code-execution',
  'ai/a7-agents-prod/agent-identity-oauth',
  'ai/a8-evals/error-analysis',
  'ai/a8-evals/judges',
  'ai/a8-evals/trajectory-evals',
  'ai/a9-llmops/tracing',
  'ai/a10-safety/prompt-injection',
  'ai/a10-safety/tool-permissions',
  'ai/a13-cases/support-agent',
  'ai/a13-cases/coding-agent',
];

const aiMlInfra = [
  'ai/a1-model-function/forward-pass',
  'ai/a1-model-function/attention-cost',
  'ai/a2-inference-cost/gpu-memory-math',
  'ai/a2-inference-cost/prefill-decode',
  'ai/a2-inference-cost/batching-throughput',
  'ai/a2-inference-cost/quantization-small-models',
  'ai/e1-classic-ml/problem-framing',
  'ai/e1-classic-ml/data-labels',
  'ai/e1-classic-ml/features-store',
  'ai/e1-classic-ml/retrieval-ranking',
  'ai/e1-classic-ml/offline-online-metrics',
  'ai/e1-classic-ml/drift-monitoring',
  'ai/e1-classic-ml/ab-testing-models',
  'ai/e1-classic-ml/online-learning',
  'ai/e1-classic-ml/fraud-detection',
  'ai/e1-classic-ml/michelangelo-monolith-radar',
  'ai/e2-training/scaling-laws',
  'ai/e2-training/data-pipelines',
  'ai/e2-training/memory-per-parameter',
  'ai/e2-training/data-parallel-zero',
  'ai/e2-training/model-parallelism',
  'ai/e2-training/mixed-precision-checkpoints',
  'ai/e2-training/failures-at-scale',
  'ai/e3-inference-deep/continuous-batching',
  'ai/e3-inference-deep/paged-attention',
  'ai/e3-inference-deep/speculative-decoding',
  'ai/e3-inference-deep/disaggregation',
  'ai/e3-inference-deep/parallelism-moe',
  'ai/e3-inference-deep/serving-engines',
  'ai/e3-inference-deep/gpu-autoscaling',
];

export const lists: Record<'backend' | 'ai', LessonList[]> = {
  backend: [
    { slug: 'first', name: 'First', note: 'The ideas everything else needs.', ids: first },
    { slug: 'core', name: 'Core', note: 'The main path for most readers.', ids: core },
    { slug: 'ai-code', name: 'AI Code', note: 'For engineers who build with coding agents and know backend basics.', ids: aiCode },
  ],
  ai: [
    { slug: 'first', name: 'First', note: 'The ideas everything else needs.', ids: aiFirst },
    { slug: 'core', name: 'Core', note: 'The main path for most readers.', ids: aiCore },
    { slug: 'agents', name: 'Agents', note: 'For engineers who build agents and know LLM API basics.', ids: aiAgents },
    { slug: 'ml-infra', name: 'ML Infra', note: 'For engineers who train, serve or run models.', ids: aiMlInfra },
  ],
};

/** localStorage key for the last mode picked on a track roadmap. Each track keeps its own. */
export const listKey = (track: string) => (track === 'ai' ? 'sd-list-ai' : 'sd-list');

export const coreIds = new Set([...core, ...aiCore]);
