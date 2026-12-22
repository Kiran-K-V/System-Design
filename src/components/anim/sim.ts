/**
 * Shapes shared by the live simulations. State is plain data and every function returns a new state,
 * so the player can pause, step, go back and replay exactly.
 */
export interface Sim<S extends { t: number }, A> {
  /** Runs until time `until` (ms), or until the first event after which `stop` is true. */
  run: (s: S, until: number, stop?: (s: S) => boolean) => S;
  act: (s: S, a: A) => S;
  nextEventAt: (s: S) => number;
}

/** One guided moment: do something, run until `done`, then stop and explain. `start` is the state before `act`. */
export interface Beat<S, A> {
  watch: (start: S) => string;
  act?: (start: S) => A[];
  done: (s: S, start: S) => boolean;
  saw: (s: S, start: S) => string;
}

export interface Scene<S, A> {
  id: string;
  label: string;
  setup: () => S;
  beats: Beat<S, A>[];
  /** Set to false when free play cannot continue from the end of this scene. */
  takeOver?: boolean;
}
