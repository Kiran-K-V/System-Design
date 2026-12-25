// Single source of truth for lesson order and titles.
// A lesson id is "<module.slug>/<lesson.slug>" (or "<lesson.folder>/<lesson.slug>") and matches the MDX path under src/content/lessons.

import { coreIds, lists } from './lists';

/** Core comes from the core list in lists.ts. Unset means a normal lesson. */
export type Priority = 'core' | 'reference';

export const priorityInfo: Record<Priority, { label: string }> = {
  core: { label: 'Core lesson' },
  reference: { label: 'Read when you need it' },
};

export interface LessonOutline {
  slug: string;
  title: string;
  /** Folder of the lesson file when it is not the module slug. Keeps the id stable after a move between modules. */
  folder?: string;
  /** Ids of lessons in the other track that this lesson builds on. Not filled in Phase 0. */
  crossRequires?: string[];
  /** Read only when a project needs it. Shows a bookmark. */
  reference?: true;
}

export interface ModuleOutline {
  slug: string;
  title: string;
  /** Overrides the number prefix for this module, e.g. "E1". Lesson numbers become "E1.3". */
  label?: string;
  lessons: LessonOutline[];
}

export const syllabus: ModuleOutline[] = [
  {
    slug: '00-orientation',
    title: 'Orientation',
    lessons: [
      { slug: 'how-to-use', title: 'How to Use This Site' },
      { slug: 'judging-designs', title: 'How Designs Are Judged' },
      { slug: 'design-method', title: 'A Method for Any Design' },
    ],
  },
  {
    slug: '01-one-machine',
    title: 'First Principles: One Machine',
    lessons: [
      { slug: 'request-journey', title: 'What a Computer Does With a Request' },
      { slug: 'latency-numbers', title: 'Latency Numbers' },
      { slug: 'throughput-vs-latency', title: 'Throughput vs Latency' },
      { slug: 'estimation', title: 'Back-of-Envelope Estimation' },
      { slug: 'numbers-to-know', title: 'Numbers to Know' },
    ],
  },
  {
    slug: '02-networking',
    title: 'Networking',
    lessons: [
      { slug: 'ip-tcp-udp', title: 'IP, TCP, UDP' },
      { slug: 'dns', title: 'DNS' },
      { slug: 'http-tls', title: 'HTTP and TLS' },
      { slug: 'load-balancing', title: 'Load Balancing' },
      { slug: 'real-time-transport', title: 'Real-time Transport' },
      { slug: 'rpc-grpc', title: 'RPC and gRPC' },
      { slug: 'cdn-proxies', title: 'CDN and Proxies' },
    ],
  },
  {
    slug: '03-api-design',
    title: 'API Design',
    lessons: [
      { slug: 'rest', title: 'REST Resources' },
      { slug: 'graphql-rpc', title: 'GraphQL and RPC Styles' },
      { slug: 'pagination', title: 'Pagination' },
      { slug: 'idempotency', title: 'Idempotency' },
      { slug: 'auth', title: 'Auth Basics' },
    ],
  },
  {
    slug: '04-data',
    title: 'Data: Storage From First Principles',
    lessons: [
      { slug: 'data-modeling', title: 'Data Modeling' },
      { slug: 'storage-engines', title: 'How a Database Stores Data' },
      { slug: 'indexing', title: 'Indexing' },
      { slug: 'transactions', title: 'Transactions and Isolation' },
      { slug: 'sql-vs-nosql', title: 'SQL vs NoSQL' },
      { slug: 'replication', title: 'Replication' },
      { slug: 'sharding', title: 'Sharding' },
      { slug: 'consistent-hashing', title: 'Consistent Hashing' },
      { slug: 'cap-pacelc', title: 'CAP and PACELC' },
      { slug: 'consistency-models', title: 'Consistency Models' },
      { slug: 'consensus', title: 'Consensus' },
    ],
  },
  {
    slug: '05-caching',
    title: 'Caching',
    lessons: [
      { slug: 'why-cache', title: 'Why Cache, and Where' },
      { slug: 'cache-strategies', title: 'Cache Strategies' },
      { slug: 'eviction', title: 'Eviction' },
      { slug: 'invalidation-stampede', title: 'Invalidation and Stampede' },
    ],
  },
  {
    slug: '06-async',
    title: 'Asynchronous Systems',
    lessons: [
      { slug: 'queues', title: 'Queues' },
      { slug: 'pubsub-logs', title: 'Pub/Sub and Logs' },
      { slug: 'delivery-semantics', title: 'Delivery Semantics' },
      { slug: 'backpressure-dlq', title: 'Backpressure and Dead-letter Queues' },
      { slug: 'cdc', title: 'Change Data Capture' },
    ],
  },
  {
    slug: '07-reliability',
    title: 'Reliability and Operations',
    lessons: [
      { slug: 'failure-modes', title: 'Failure Modes' },
      { slug: 'timeouts-retries', title: 'Timeouts, Retries, Backoff' },
      { slug: 'circuit-breaker', title: 'Circuit Breaker and Bulkhead' },
      { slug: 'rate-limiting', title: 'Rate Limiting Algorithms' },
      { slug: 'observability', title: 'Observability' },
    ],
  },
  {
    slug: '08-technologies',
    title: 'Key Technologies',
    lessons: [
      { slug: 'postgresql', title: 'PostgreSQL' },
      { slug: 'redis', title: 'Redis' },
      { slug: 'cassandra', title: 'Cassandra', reference: true },
      { slug: 'dynamodb', title: 'DynamoDB', reference: true },
      { slug: 'elasticsearch', title: 'Elasticsearch', reference: true },
      { slug: 'kafka', title: 'Kafka' },
      { slug: 'flink', title: 'Flink', reference: true },
      { slug: 'zookeeper', title: 'ZooKeeper / etcd', reference: true },
      { slug: 'temporal', title: 'Temporal', reference: true },
      { slug: 'api-gateway', title: 'API Gateway' },
      { slug: 'blob-storage', title: 'Blob Storage and Large Files' },
    ],
  },
  {
    slug: '09-patterns',
    title: 'Patterns',
    lessons: [
      { slug: 'scaling-reads', title: 'Scaling Reads' },
      { slug: 'scaling-writes', title: 'Scaling Writes' },
      { slug: 'real-time-updates', title: 'Real-time Updates' },
      { slug: 'contention', title: 'Dealing with Contention' },
      { slug: 'multi-step', title: 'Multi-step Processes' },
      { slug: 'long-running-tasks', title: 'Long-running Tasks' },
    ],
  },
  {
    slug: '10-advanced',
    title: 'Advanced Topics',
    lessons: [
      { slug: 'proximity-search', title: 'Proximity Search', reference: true },
      { slug: 'time-series', title: 'Time Series Databases', reference: true },
      { slug: 'big-data-structures', title: 'Big-data Structures' },
      { slug: 'vector-databases', title: 'Vector Databases', reference: true },
      { slug: 'ids-and-time', title: 'Distributed IDs and Time' },
    ],
  },
  // Modules 14-17 come before the case studies in reading order. Their slugs keep
  // the 14-17 prefix so ids stay stable; the displayed number is the array index.
  {
    slug: '14-data-patterns',
    title: 'Data Patterns at Scale',
    lessons: [
      { slug: 'event-sourcing-cqrs', title: 'Event Sourcing and CQRS', reference: true },
      { slug: 'analytics-storage', title: 'Analytics Storage: OLAP and Columnar Stores' },
      { slug: 'batch-processing', title: 'Batch Processing' },
    ],
  },
  {
    slug: '15-services',
    title: 'Service Boundaries',
    lessons: [
      { slug: 'monolith-to-services', title: 'Monolith, Modular Monolith, Microservices' },
      { slug: 'data-ownership', title: 'Data Ownership Across Services' },
      { slug: 'service-mesh', title: 'Service Discovery and Service Mesh', reference: true },
    ],
  },
  {
    slug: '16-security',
    title: 'Security in Depth',
    lessons: [
      { slug: 'authorization', title: 'Authorization Models' },
      { slug: 'multi-tenancy', title: 'Multi-Tenancy and Isolation' },
      { slug: 'encryption-and-secrets', title: 'Encryption and Secrets' },
      { slug: 'api-threats', title: 'Common API Attacks and Defences' },
    ],
  },
  {
    slug: '17-shipping',
    title: 'Shipping Changes Safely',
    lessons: [
      { slug: 'deploy-strategies', title: 'Deploy Strategies' },
      { slug: 'feature-flags', title: 'Feature Flags' },
      { slug: 'schema-migrations', title: 'Zero-Downtime Schema Migrations' },
      { slug: 'config-changes', title: 'Configuration as a Deploy' },
      { slug: 'containers-orchestration', title: 'Containers and Orchestration' },
    ],
  },
  {
    slug: '11-breakdowns',
    title: 'Case Studies',
    lessons: [
      { slug: 'bitly', title: 'URL Shortener' },
      { slug: 'rate-limiter', title: 'Rate Limiter' },
      { slug: 'dropbox', title: 'Dropbox' },
      { slug: 'ticketmaster', title: 'Ticketmaster' },
      { slug: 'news-feed', title: 'News Feed' },
      { slug: 'whatsapp', title: 'WhatsApp' },
      { slug: 'uber', title: 'Uber' },
      { slug: 'web-crawler', title: 'Web Crawler' },
      { slug: 'ad-click-aggregator', title: 'Ad Click Aggregator' },
      { slug: 'job-scheduler', title: 'Job Scheduler' },
      { slug: 'payment-system', title: 'Payment System' },
      { slug: 'google-docs', title: 'Google Docs' },
    ],
  },
  {
    slug: '12-in-the-wild',
    title: 'In the Wild',
    lessons: [
      { slug: 'discord-messages', title: 'Discord Message Storage' },
      { slug: 'figma-multiplayer', title: 'Figma Multiplayer' },
      { slug: 'shopify-inventory', title: 'Shopify Inventory' },
      { slug: 'slack-job-queue', title: 'Slack Job Queue' },
    ],
  },
  {
    slug: '13-building-with-ai',
    title: 'Building Systems with AI',
    lessons: [
      { slug: 'driving-coding-agents', title: 'Driving Coding Agents', crossRequires: ['ai/a6-agents/agent-loop', 'ai/a13-cases/coding-agent'] },
      { slug: 'ai-in-the-design-loop', title: 'AI in the Design Loop' },
      { slug: 'contracts-first', title: 'Contracts Before Code' },
      { slug: 'ai-code-failure-modes', title: 'How AI Backend Code Breaks' },
      { slug: 'ai-code-security', title: 'Security of AI-Written Code' },
      { slug: 'verifying-ai-code', title: 'Making Verification Real' },
      { slug: 'agents-near-production', title: 'Agents Near Production' },
      { slug: 'large-changes-with-ai', title: 'Large Changes with AI' },
    ],
  },
  {
    slug: '11-breakdowns-extra',
    title: 'More Case Studies',
    lessons: [
      { slug: 'live-comments', title: 'Live Comments', folder: '11-breakdowns' },
      { slug: 'youtube', title: 'YouTube', folder: '11-breakdowns' },
      { slug: 'top-k', title: 'Top-K', folder: '11-breakdowns' },
      { slug: 'yelp', title: 'Yelp', folder: '11-breakdowns' },
      { slug: 'post-search', title: 'Post Search', folder: '11-breakdowns' },
      { slug: 'distributed-cache', title: 'Distributed Cache', folder: '11-breakdowns' },
      { slug: 'notification-system', title: 'Notification System', folder: '11-breakdowns' },
      { slug: 'online-auction', title: 'Online Auction', folder: '11-breakdowns' },
      { slug: 'metrics-monitoring', title: 'Metrics Monitoring', folder: '11-breakdowns' },
      { slug: 'robinhood', title: 'Robinhood', folder: '11-breakdowns' },
      { slug: 'flash-sale', title: 'Flash Sale', folder: '11-breakdowns' },
      { slug: 'chatgpt', title: 'ChatGPT-style App', folder: '11-breakdowns' },
      { slug: 'upi-payments', title: 'UPI Payments', folder: '11-breakdowns' },
      { slug: 'irctc-tatkal', title: 'IRCTC Tatkal Booking', folder: '11-breakdowns' },
      { slug: 'hotstar-live-streaming', title: 'Live Sports Streaming', folder: '11-breakdowns' },
      { slug: 'food-delivery-dispatch', title: 'Food Delivery Dispatch', folder: '11-breakdowns' },
    ],
  },
];

export type TrackKey = 'backend' | 'ai';

export interface SyllabusLesson {
  id: string;
  title: string;
  number: string;
  moduleTitle: string;
  moduleSlug: string;
  /** Position of the module inside its own track. */
  moduleIndex: number;
  track: TrackKey;
  /** Position in the combined order (all backend lessons, then all AI lessons). */
  index: number;
  written: boolean;
  crossRequires: string[];
  priority?: Priority;
}

export interface SyllabusModule {
  slug: string;
  title: string;
  /** Position inside the track. */
  number: number;
  /** Shown to readers: a plain number in both tracks, e.g. "4". */
  label: string;
  track: TrackKey;
  lessons: SyllabusLesson[];
}

/** Numbers one track's outline. `offset` is the count of lessons that come before it in the combined order. */
export function buildSyllabus(
  outline: ModuleOutline[],
  written: { id: string }[],
  prefix: string,
  track: TrackKey = 'backend',
  offset = 0,
): { modules: SyllabusModule[]; flat: SyllabusLesson[] } {
  const flat: SyllabusLesson[] = [];
  const modules = outline.map((m, mi) => {
    const label = m.label ?? `${prefix}${mi}`;
    return {
      slug: m.slug,
      title: m.title,
      number: mi,
      label,
      track,
      lessons: m.lessons.map((l, li) => {
        const id = `${l.folder ?? m.slug}/${l.slug}`;
        const lesson: SyllabusLesson = {
          id,
          title: l.title,
          number: `${label}.${li + 1}`,
          moduleTitle: m.title,
          moduleSlug: m.slug,
          moduleIndex: mi,
          track,
          index: offset + flat.length,
          written: written.some((w) => w.id === id),
          crossRequires: l.crossRequires ?? [],
          priority: coreIds.has(id) ? 'core' : l.reference && 'reference',
        };
        flat.push(lesson);
        return lesson;
      }),
    };
  });
  return { modules, flat };
}

/** Fails the build when a lesson file is not in the outline, or requires a missing or later lesson. */
export function checkSyllabus(flat: SyllabusLesson[], written: { id: string; requires: string[] }[]) {
  const byId = new Map(flat.map((l) => [l.id, l]));
  for (const [track, list] of Object.entries(lists).flatMap(([t, all]) => all.map((l) => [t, l] as const))) {
    if (new Set(list.ids).size !== list.ids.length) throw new Error(`List "${list.slug}" has a duplicate lesson`);
    for (const id of list.ids) {
      const l = byId.get(id);
      if (!l?.written || l.track !== track) throw new Error(`List "${list.slug}" of track "${track}" has unknown lesson "${id}"`);
    }
  }
  for (const w of written) {
    const self = byId.get(w.id);
    if (!self) throw new Error(`Lesson "${w.id}" is not in src/lib/syllabus.ts or src/lib/ai-syllabus.ts`);
    for (const r of w.requires) {
      const dep = byId.get(r);
      if (!dep) throw new Error(`Lesson "${w.id}" requires unknown lesson "${r}"`);
      if (dep.index >= self.index)
        throw new Error(`Lesson "${w.id}" requires "${r}", which comes later in the syllabus`);
    }
  }
}
