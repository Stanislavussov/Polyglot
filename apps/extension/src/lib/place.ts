export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const GAP = 8;

/** Under the word when there is room, above it when there is not, always inside the window. */
export function placeCard(
  word: Box | null,
  card: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number } {
  const clamp = (value: number, size: number, room: number) => Math.max(GAP, Math.min(value, room - size - GAP));
  if (!word) return { left: clamp(view.width, card.width, view.width), top: GAP };
  const below = word.top + word.height + GAP;
  const above = word.top - card.height - GAP;
  const top = below + card.height + GAP <= view.height || above < GAP ? below : above;
  return { left: clamp(word.left, card.width, view.width), top: clamp(top, card.height, view.height) };
}
