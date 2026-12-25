export interface ScrubPoint {
  x: number;
  y: number;
}

export interface ScrubBar {
  top: number;
  /** Right edge of each button, left to right: their widths follow their names. */
  rights: readonly number[];
}

// A thumb sliding along the bar drifts upwards; only a deliberate drag into the page lets go, as in the iOS tab bar.
const LET_GO_ABOVE_PX = 80;

export function dockSlotAt(point: ScrubPoint, bar: ScrubBar): number | null {
  if (bar.rights.length === 0) return null;
  if (point.y < bar.top - LET_GO_ABOVE_PX) return null;
  const slot = bar.rights.findIndex((right) => point.x < right);
  return slot === -1 ? bar.rights.length - 1 : slot;
}

export function scrubTicks(previous: number | null, next: number | null): boolean {
  return next !== null && next !== previous;
}
