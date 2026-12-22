/** Retry wait policies for the Timeouts and Retries lesson. */

export type Policy = 'fixed' | 'expo' | 'full' | 'equal' | 'decorrelated';

export const POLICIES: { id: Policy; label: string }[] = [
  { id: 'fixed', label: 'Fixed delay' },
  { id: 'expo', label: 'Backoff, no jitter' },
  { id: 'full', label: 'Full jitter' },
  { id: 'equal', label: 'Equal jitter' },
  { id: 'decorrelated', label: 'Decorrelated jitter' },
];

/** Same formulas as the AWS Architecture Blog simulator. n counts retries so far, starting at 0. */
export function waitMs(policy: Policy, n: number, prevSleep: number, p: { baseMs: number; capMs: number }, rand: () => number): number {
  const expo = Math.min(p.capMs, p.baseMs * 2 ** n);
  switch (policy) {
    case 'fixed':
      return p.baseMs;
    case 'expo':
      return expo;
    case 'full':
      return rand() * expo;
    case 'equal':
      return expo / 2 + rand() * (expo / 2);
    case 'decorrelated':
      return Math.min(p.capMs, p.baseMs + rand() * (prevSleep * 3 - p.baseMs));
  }
}

