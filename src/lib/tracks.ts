// The one place that knows about tracks: names, parts, accents and every lesson URL.
import { syllabus, type ModuleOutline, type TrackKey } from './syllabus';
import { aiSyllabus } from './ai-syllabus';

export type TrackId = TrackKey;

export interface Part {
  title: string;
  modules: number[];
  /** Checkpoint note after the part: three skills the reader can test on themselves. */
  can: string[];
  /** The gap the next part fills. On the last part, what to do after the track. */
  next: string;
  /** Set when the part is not on the core path. Says who needs it. The track home shows it next to an "optional" tag. */
  optional?: string;
}

export interface Track {
  id: TrackId;
  name: string;
  short: string;
  tagline: string;
  outline: ModuleOutline[];
  parts: Part[];
  /** Prefix before the module number. '' for both tracks (4.11, 5.1). A module `label` overrides it. */
  numberPrefix: string;
  /** Three "you will be able to" lines. Placeholder copy. */
  bullets: string[];
  /** Modules at or below this index are Beginner, then Intermediate up to `intermediateTo`, then Advanced. */
  levels: [number, number];
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export const tracks: Record<TrackId, Track> = {
  backend: {
    id: 'backend',
    name: 'Backend System Design',
    short: 'Backend',
    tagline: 'How real systems stay fast, correct and up, and how to choose between the designs that get them there.',
    outline: syllabus,
    numberPrefix: '',
    parts: [
      { title: 'Foundations', modules: [0, 1, 2],
        can: ['Trace a request from DNS to the server and back.', 'Estimate QPS, storage and bandwidth on paper.', 'Pick TCP, UDP, WebSockets or gRPC and say why.'],
        next: 'Where the data lives, and how an API exposes it.' },
      { title: 'Building blocks', modules: [3, 4, 5],
        can: ['Design a clean API with safe retries.', 'Choose a database, index and shard key, and defend it.', 'Put a cache in front of it without serving stale data by accident.'],
        next: 'What happens when the parts talk to each other, and fail.' },
      { title: 'Distributed systems', modules: [6, 7, 8],
        can: ['Move slow work onto a queue and keep delivery correct.', 'Survive timeouts, retries and overload without a cascade.', 'Name the right tool (Kafka, Redis, Cassandra) for each job.'],
        next: 'Repeatable answers for hard, recurring problems.' },
      { title: 'Patterns and advanced', modules: [9, 10],
        can: ['Scale reads and writes past one database.', 'Handle contention, large files and long jobs.', 'Reach for geo, time-series or vector stores when they fit.'],
        next: 'Data at scale, and where one service ends and the next begins.' },
      { title: 'Data and services', modules: [11, 12],
        can: ['Choose event sourcing, CQRS or a column store, and say what each costs.', 'Draw service boundaries by business area and give each piece of data one owner.', 'Explain what a service mesh adds, and how retries multiply across layers.'],
        next: 'Keep it safe, and change it without breaking it.' },
      { title: 'Running systems', modules: [13, 14],
        can: ['Check access on every object and keep tenants apart.', 'Encrypt data with envelope keys and stop common API attacks.', 'Ship code, schema and config changes with canaries, flags and rollbacks.'],
        next: 'Put it all together under a clock.' },
      { title: 'Practice', modules: [15, 16],
        can: ['Drive a full design from requirements to deep dives.', 'Trade off cost, latency and consistency out loud.', 'Compare your design with how real companies built it.'],
        next: 'Build it for real, faster, with AI doing the typing.' },
      { title: 'Building with AI', modules: [17],
        can: ['Use AI to draft and critique a design without trusting its numbers.', 'Spot the backend bugs AI code tends to ship: retries, races, missing auth.', 'Gate agent changes with real tests, safe migrations and least privilege.'],
        next: 'Teach a design to someone else. That is the real test. The part below is optional.' },
      { title: 'Extra practice', modules: [18], optional: 'For more interview practice. Pick the problems you want.',
        can: ['Design a video site, a live match stream or a food delivery app.', 'Handle a crowd that all wants one item.', 'Move money between banks without paying twice.'],
        next: 'Pick one design and explain it to a friend without notes.' },
    ],
    bullets: [
      'Pick the database and say which limit decided it.',
      'Find the cause when a system fails.',
      'Spot the flaw in a design an agent proposes.',
    ],
    levels: [1, 5],
  },
  ai: {
    id: 'ai',
    name: 'AI System Design',
    short: 'AI',
    tagline: 'How to build with models and judge what they produce: APIs, context, retrieval, agents, evals and safety, in production.',
    outline: aiSyllabus,
    numberPrefix: '',
    parts: [
      { title: 'Foundations', modules: [0, 1],
        can: ['Explain what a model does from tokens to output.', 'Say why it hallucinates and what the context window costs.', 'Estimate GPU memory, latency and cost for a model call on paper.'],
        next: 'Call models from your code, and give them the right context.' },
      { title: 'Building with models', modules: [2, 3, 4],
        can: ['Wire an LLM API with streaming, structured output, tools, retries and cost metering.', 'Budget the context window and lay out a cache-friendly prompt.', 'Build retrieval that finds the right chunk, with permissions.'],
        next: 'Let the model act: loops, tools and graphs.' },
      { title: 'Agents', modules: [5, 6],
        can: ['Draw an agent as a graph with state, tools and an exit rule.', 'Stop a runaway loop with budgets, and resume a run after a crash.', 'Add approvals, sandboxes and per-user auth to an agent.'],
        next: 'Prove it works, and keep it working.' },
      { title: 'Quality and trust', modules: [7, 8, 9],
        can: ['Build an eval set, grade agent runs, and read a benchmark with doubt.', 'Trace, cost, debug and roll back a model or prompt change.', 'Threat-model prompt injection and lock down tools.'],
        next: 'Full designs end to end.' },
      { title: 'Real systems', modules: [10],
        can: ['Drive a full agent design from goal to evals.', 'Price and budget a case with live numbers.', 'Compare your design with how real teams built it.'],
        next: 'Ship something small and measure it. That is the real test. The parts below are optional.' },
      { title: 'Fine-tuning and media', modules: [11, 12], optional: 'For products that need a tuned model, voice, images or video.',
        can: ['Choose between prompting, RAG and fine-tuning.', 'Explain SFT, LoRA, preference tuning and reinforcement fine-tuning.', 'Budget latency for a voice or image pipeline.'],
        next: 'The machinery below the model API.' },
      { title: 'ML infrastructure', modules: [13, 14, 15], optional: 'For ML infrastructure roles.',
        can: ['Design a feature store, a ranking cascade and a fraud scorer.', 'Plan a training run across many GPUs.', 'Explain PagedAttention, speculative decoding and prefill/decode splits.'],
        next: 'Go deeper in the area your role needs.' },
    ],
    bullets: [
      'Choose between a workflow and an agent, and say why.',
      'Build retrieval that finds the right page.',
      'Ship an agent you can evaluate and trust.',
    ],
    levels: [1, 7],
  },
};

export const trackIds: TrackId[] = ['backend', 'ai'];

export const trackOf = (id: string): TrackId => (id.startsWith('ai/') ? 'ai' : 'backend');

/** Reader-facing difficulty from the module position inside its track. */
export function levelOf(track: TrackId, moduleIndex: number): 'Beginner' | 'Intermediate' | 'Advanced' {
  const [a, b] = tracks[track].levels;
  return moduleIndex <= a ? 'Beginner' : moduleIndex <= b ? 'Intermediate' : 'Advanced';
}

/** URL of a track home. */
export const trackHref = (track: TrackId) => `${BASE}/learn/${track}/`;

/** URL of the drills page, optionally filtered to one track and one part of it. */
export const drillsHref = (track?: TrackId, part?: number) =>
  `${BASE}/drills/${track ? `?track=${track}${part === undefined ? '' : `&part=${part}`}` : ''}`;

/** Index of the part that holds a module, or -1. */
export const partOf = (track: TrackId, moduleIndex: number) => tracks[track].parts.findIndex((p) => p.modules.includes(moduleIndex));

/** URL of a lesson page. The only place that builds one. AI ids lose their `ai/` prefix in the URL. */
export function lessonHref(id: string): string {
  return trackOf(id) === 'ai' ? `${BASE}/learn/ai/${id.slice(3)}/` : `${BASE}/learn/backend/${id}/`;
}
