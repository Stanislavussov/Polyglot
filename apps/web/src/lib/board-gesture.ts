export type BoardGesture = "wait" | "scroll" | "draw";

/** A finger held this long on a letter means it, even if it then goes straight up or down. */
export const HOLD_MS = 130;
/** Under this many pixels a finger is only settling. */
const SLOP_PX = 8;

/**
 * What a finger on the board is doing: a quick flick up or down scrolls the page, everything else spells.
 * The page only scrolls vertically, so a sideways start is never mistaken for it and needs no hold.
 */
export function boardGesture(dx: number, dy: number, heldMs: number): BoardGesture {
  if (heldMs >= HOLD_MS) return "draw";
  if (Math.hypot(dx, dy) < SLOP_PX) return "wait";
  return Math.abs(dy) > Math.abs(dx) ? "scroll" : "draw";
}
