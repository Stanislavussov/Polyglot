export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const GAP = 8;

type Size = Pick<Box, "width" | "height">;
export type Side = "below" | "above";

export function sideFor(word: Box | null, card: Size, view: Size): Side {
  if (!word) return "below";
  const fitsBelow = word.top + word.height + GAP + card.height + GAP <= view.height;
  return fitsBelow || word.top - card.height - GAP < GAP ? "below" : "above";
}

/** Under the word when there is room, above it when there is not, always inside the window. */
export function placeCard(
  word: Box | null,
  card: Size,
  view: Size,
  side: Side = sideFor(word, card, view),
): { left: number; top: number } {
  const clamp = (value: number, size: number, room: number) => Math.max(GAP, Math.min(value, room - size - GAP));
  if (!word) return { left: clamp(view.width, card.width, view.width), top: GAP };
  const top = side === "below" ? word.top + word.height + GAP : word.top - card.height - GAP;
  return { left: clamp(word.left, card.width, view.width), top: clamp(top, card.height, view.height) };
}
