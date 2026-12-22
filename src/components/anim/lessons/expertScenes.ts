import type { Scene } from '../sim.ts';
import { copyOn, createWorld, EXPERTS, gpuName, HOT, HOT_HOME, linesOf, PER_GPU, GPUS, run, sameConfig, stepMsFor, tokensFor, WORK_MS, type Action, type World } from './expertSim.ts';

export const SEED = 11;
/** No scene beat may need more simulated time than this. scripts/test-expert-sim.mjs checks it. */
export const BEAT_LIMIT_MS = 45;

const TOTAL = GPUS * PER_GPU;
const C = EXPERTS[HOT];
const D = EXPERTS[HOT + 1];
const HOT_GPU = gpuName(HOT_HOME);
const list = (xs: (number | string)[]) => `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
const others = (xs: number[]) => xs.filter((_, g) => g !== HOT_HOME);

const lastMs = (w: World) => w.history.at(-1)!.ms;
/** The step that was running, or the next one, has all its results at home. */
const home = (index: number) => (w: World) => (w.history.at(-1)?.index ?? 0) >= index;
const lined = (index: number) => (w: World) => w.step.index >= index && w.t >= w.step.arrive;
/** One hot step is over and all results are home. */
const afterHotStep = () => run(createWorld(SEED, true), Infinity, home(1));
const EVEN_MS = stepMsFor(linesOf(createWorld(SEED).config));

export const SCENES: Scene<World, Action>[] = [
  {
    id: 'even',
    takeOver: false,
    label: 'Even load',
    setup: () => createWorld(SEED),
    beats: [
      {
        watch: () => `The router, a small neural network, stamps each token with the letter of its expert. Then each token flies to the GPU that holds that expert. All GPUs send to all GPUs, so this exchange is called the all-to-all.`,
        done: lined(1),
        saw: (w) => `Every token now stands in the line of its expert's GPU. The router spread them evenly, so each line has ${w.step.lines[0]} tokens.`,
      },
      {
        watch: () => 'Each GPU works through its line, one token at a time. Then the results fly back to the GPU where each token started. Follow one shape.',
        done: home(1),
        saw: (w) => `All four GPUs finished together, so no GPU waited. Every result is back at its home GPU. The step took ${lastMs(w)} ms.`,
      },
    ],
  },
  {
    id: 'hot',
    takeOver: false,
    label: 'Hot expert',
    setup: () => createWorld(SEED, true),
    beats: [
      {
        watch: () => `The traffic turns to code, and expert ${C} is good at code. The router now stamps ${tokensFor(true, HOT)} of the ${TOTAL} tokens with ${C}. Expert ${C} lives on ${HOT_GPU}.`,
        done: lined(1),
        saw: (w) => `${HOT_GPU} has a line of ${w.step.lines[HOT_HOME]} tokens. The other GPUs have ${list(others(w.step.lines))}.`,
      },
      {
        watch: () => 'The dashed line is the clock. Watch the GPUs that finish their line early.',
        done: (w) => w.t >= w.step.workDone,
        saw: (w) =>
          `Three GPUs were done, but they could not go on. They waited ${list(others(w.step.lines).map((n) => (Math.max(...w.step.lines) - n) * WORK_MS))} ms for ${HOT_GPU}. The next part of the model needs every result.`,
      },
      {
        watch: () => 'Only now can the results fly home.',
        done: home(1),
        saw: (w) => `The step took ${lastMs(w)} ms, not ${EVEN_MS} ms. The token count is the same as before. One hot expert set the pace for all ${GPUS} GPUs.`,
      },
    ],
  },
  {
    id: 'move',
    takeOver: false,
    label: 'Move others',
    setup: afterHotStep,
    beats: [
      {
        watch: () => `One idea is to give ${HOT_GPU} less to do. Expert ${D} moves to ${gpuName(3)}, which has a free memory place. Only ${C} stays behind.`,
        act: () => [{ type: 'move', expert: HOT + 1, to: 3 }],
        done: lined(2),
        saw: (w, s) => `${HOT_GPU} still has ${w.step.lines[HOT_HOME]} tokens, all for ${C}. Before the move it had ${s.step.lines[HOT_HOME]}.`,
      },
      {
        watch: () => `Do the other GPUs still wait for ${HOT_GPU}?`,
        done: home(2),
        saw: (w, s) => `They do. The step took ${lastMs(w)} ms, and before the move it took ${lastMs(s)} ms. The hot expert alone is the load, so moving its neighbor helps little.`,
      },
    ],
  },
  {
    id: 'copy',
    label: 'Copy it',
    setup: afterHotStep,
    beats: [
      {
        watch: () => `The next idea is to split the work of ${C} itself. A copy of expert ${C} goes into a free memory place on the GPU with the least work. The router sends ${C} tokens to both.`,
        act: () => [{ type: 'copy' }],
        done: lined(2),
        saw: (w) => {
          const g = copyOn(w.config)!;
          const toC = (gpu: number) => w.step.tokens.filter((k) => k.gpu === gpu && k.expert === HOT).length;
          return `The ${tokensFor(true, HOT)} tokens for ${C} split into ${toC(HOT_HOME)} on ${HOT_GPU} and ${toC(g)} on ${gpuName(g)}. The longest line is now ${Math.max(...w.step.lines)}, not ${tokensFor(true, HOT) + 1}.`;
        },
      },
      {
        watch: () => 'Two GPUs now share the hot work. Watch how long the other two wait this time.',
        done: home(2),
        saw: (w, s) =>
          `The step took ${lastMs(w)} ms, down from ${lastMs(s)} ms. The price is memory: the copy fills a place on ${gpuName(copyOn(w.config)!)}. A real model pays it in every layer where this expert is hot.`,
      },
    ],
  },
];

export const freeWorld = () => createWorld(SEED);

/** One plain sentence or two on the free-play state, with something to try. */
export function describe(w: World): string {
  const { want, config } = w;
  const lines = linesOf(want);
  const ms = stepMsFor(lines);
  const g = copyOn(want);
  const next = sameConfig(want, config) ? '' : 'From the next step: ';
  if (want.hot && g === null) return `${next}Expert ${C} is hot. ${HOT_GPU} has ${lines[HOT_HOME]} tokens, the others wait, and a step takes ${ms} ms. Copy the hot expert.`;
  if (want.hot) return `${next}Two GPUs share the work of ${C}, and a step takes ${ms} ms. The copy fills a memory place on ${gpuName(g!)}. Try even traffic.`;
  if (g !== null) return `${next}The traffic is even, but the copy stays. It still takes a memory place, and the lines are uneven again: ${ms} ms per step. Remove the copy.`;
  return `${next}Even traffic: every GPU has ${lines[0]} tokens, and a step takes ${ms} ms. Make an expert hot.`;
}
