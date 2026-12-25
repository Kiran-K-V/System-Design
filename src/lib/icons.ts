// Icons for the roadmap: one per module, one per lesson list. Deep imports keep the dev server from loading the whole icon set.
import Activity from '@lucide/astro/icons/activity';
import AudioLines from '@lucide/astro/icons/audio-lines';
import Bot from '@lucide/astro/icons/bot';
import BotMessageSquare from '@lucide/astro/icons/bot-message-square';
import Boxes from '@lucide/astro/icons/boxes';
import Braces from '@lucide/astro/icons/braces';
import BrainCircuit from '@lucide/astro/icons/brain-circuit';
import BuildingComplex from '@lucide/astro/icons/building-complex';
import ChartColumn from '@lucide/astro/icons/chart-column';
import ChartScatter from '@lucide/astro/icons/chart-scatter';
import CodeXml from '@lucide/astro/icons/code-xml';
import Compass from '@lucide/astro/icons/compass';
import Cpu from '@lucide/astro/icons/cpu';
import Database from '@lucide/astro/icons/database';
import Dumbbell from '@lucide/astro/icons/dumbbell';
import Flag from '@lucide/astro/icons/flag';
import FlaskConical from '@lucide/astro/icons/flask-conical';
import Gauge from '@lucide/astro/icons/gauge';
import Layers from '@lucide/astro/icons/layers';
import Library from '@lucide/astro/icons/library';
import LifeBuoy from '@lucide/astro/icons/life-buoy';
import ListOrdered from '@lucide/astro/icons/list-ordered';
import MemoryStick from '@lucide/astro/icons/memory-stick';
import Network from '@lucide/astro/icons/network';
import PencilRuler from '@lucide/astro/icons/pencil-ruler';
import Plug from '@lucide/astro/icons/plug';
import Puzzle from '@lucide/astro/icons/puzzle';
import Rocket from '@lucide/astro/icons/rocket';
import Server from '@lucide/astro/icons/server';
import ShieldExclamationPoint from '@lucide/astro/icons/shield-exclamation-point';
import ShieldCheck from '@lucide/astro/icons/shield-check';
import SlidersHorizontal from '@lucide/astro/icons/sliders-horizontal';
import SquareTerminal from '@lucide/astro/icons/square-terminal';
import Telescope from '@lucide/astro/icons/telescope';
import TextSearch from '@lucide/astro/icons/text-search';
import Workflow from '@lucide/astro/icons/workflow';
import Wrench from '@lucide/astro/icons/wrench';
import Zap from '@lucide/astro/icons/zap';

/** Keyed by module slug. */
export const moduleIcons: Record<string, typeof Flag> = {
  '00-orientation': Compass,
  '01-one-machine': Server,
  '02-networking': Network,
  '03-api-design': Braces,
  '04-data': Database,
  '05-caching': Zap,
  '06-async': ListOrdered,
  '07-reliability': LifeBuoy,
  '08-technologies': Wrench,
  '09-patterns': Puzzle,
  '10-advanced': Telescope,
  '14-data-patterns': ChartColumn,
  '15-services': Boxes,
  '16-security': ShieldCheck,
  '17-shipping': Rocket,
  '11-breakdowns': PencilRuler,
  '12-in-the-wild': BuildingComplex,
  '13-building-with-ai': BotMessageSquare,
  '11-breakdowns-extra': Library,
  'ai/a1-model-function': BrainCircuit,
  'ai/a2-inference-cost': Gauge,
  'ai/a3-llm-apis': Plug,
  'ai/a4-context': SquareTerminal,
  'ai/a5-rag': TextSearch,
  'ai/a6-agents': Bot,
  'ai/a7-agents-prod': Workflow,
  'ai/a8-evals': FlaskConical,
  'ai/a9-llmops': Activity,
  'ai/a10-safety': ShieldExclamationPoint,
  'ai/a13-cases': BuildingComplex,
  'ai/a11-finetuning': SlidersHorizontal,
  'ai/a12-multimodal': AudioLines,
  'ai/e1-classic-ml': ChartScatter,
  'ai/e2-training': Dumbbell,
  'ai/e3-inference-deep': MemoryStick,
};

/** Keyed by list slug. Core has no entry: it uses the gold star from PriorityMark. */
export const listIcons: Record<string, typeof Flag> = {
  first: Flag,
  'ai-code': CodeXml,
  agents: Bot,
  'ml-infra': Cpu,
  all: Layers,
};
