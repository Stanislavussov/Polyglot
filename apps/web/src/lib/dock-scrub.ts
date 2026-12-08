export interface ScrubPoint {
  x: number;
  y: number;
}

export interface ScrubBar {
  left: number;
  top: number;
  width: number;
}

// A thumb sliding along the bar drifts upwards; only a deliberate drag into the page lets go, as in the iOS tab bar.
const LET_GO_ABOVE_PX = 80;

export function dockSlotAt(point: ScrubPoint, bar: ScrubBar, count: number): number | null {
  if (count <= 0 || bar.width <= 0) return null;
  if (point.y < bar.top - LET_GO_ABOVE_PX) return null;
  const slot = Math.floor(((point.x - bar.left) / bar.width) * count);
  return Math.min(count - 1, Math.max(0, slot));
}

export function scrubTicks(previous: number | null, next: number | null): boolean {
  return next !== null && next !== previous;
}
