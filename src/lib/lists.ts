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

/** The AI track has no lists yet, so its roadmap shows no modes. */
export const lists: Record<'backend' | 'ai', LessonList[]> = {
  backend: [
    { slug: 'first', name: 'First', note: 'The ideas everything else needs.', ids: first },
    { slug: 'core', name: 'Core', note: 'The main path for most readers.', ids: core },
    { slug: 'ai-code', name: 'AI Code', note: 'For engineers who build with coding agents and know backend basics.', ids: aiCode },
  ],
  ai: [],
};

/** localStorage key for the last mode picked on a roadmap. */
export const LIST_KEY = 'sd-list';

export const coreIds = new Set(core);
