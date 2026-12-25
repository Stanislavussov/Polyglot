const CEILING = 95;

/** How full (0 to 95, in percent) to draw the bar of a job that reports no progress, from how long it usually takes. */
export function expectedProgress(elapsedMs: number, usualMs: number): number {
  return CEILING * (1 - Math.exp((-2 * Math.max(0, elapsedMs)) / usualMs));
}
