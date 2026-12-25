/** A rectangle in fractions of the photo's width and height. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PrintedWord {
  text: string;
  box: Box;
}

/** A word as it is compared: no case, no accents, no punctuation. The reader loses accents first. */
export function plainWord(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

/** Misread letters allowed: none in a short word, where one letter makes another word. */
const slack = (length: number) => (length >= 9 ? 2 : length >= 5 ? 1 : 0);

/** The printed word a picked one stands for: the first exact match on the page, else the nearest close one. */
export function findPrinted<T extends PrintedWord>(picked: string, printed: readonly T[]): T | null {
  const wanted = plainWord(picked);
  if (!wanted) return null;
  let best: T | null = null;
  let bestDistance = slack(wanted.length) + 1;
  for (const candidate of printed) {
    const text = plainWord(candidate.text);
    if (Math.abs(text.length - wanted.length) >= bestDistance) continue;
    const distance = editDistance(wanted, text);
    if (distance === 0) return candidate;
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

interface Size {
  width: number;
  height: number;
}

/** The printed word under a finger, or the nearest one within `reach` pixels: small print is thinner than a fingertip. */
export function wordAt<T extends PrintedWord>(
  point: { x: number; y: number },
  printed: readonly T[],
  stage: Size,
  reach: number,
): T | null {
  let best: T | null = null;
  let bestDistance = reach;
  for (const word of printed) {
    const left = word.box.x * stage.width;
    const top = word.box.y * stage.height;
    const dx = Math.max(left - point.x, 0, point.x - (left + word.box.width * stage.width));
    const dy = Math.max(top - point.y, 0, point.y - (top + word.box.height * stage.height));
    const distance = Math.hypot(dx, dy);
    if (distance === 0) return word;
    if (distance <= bestDistance) {
      best = word;
      bestDistance = distance;
    }
  }
  return best;
}

export interface Label {
  box: Box;
  size: Size;
  /** The place below the word is taken by something else. */
  onlyAbove?: boolean;
}

const GAP = 2;

/**
 * Where each translation goes, in pixels: above its word, else below it, inside the photo, never over
 * another translation or another marked word. Null when there is no room; that word is still marked,
 * and its translation is in the list under the photo.
 */
export function placeLabels(labels: readonly Label[], stage: Size): ({ x: number; y: number } | null)[] {
  const words = labels.map(({ box }) => ({
    x: box.x * stage.width,
    y: box.y * stage.height,
    width: box.width * stage.width,
    height: box.height * stage.height,
  }));
  const taken: Box[] = [];
  return labels.map(({ size, onlyAbove }, index) => {
    const word = words[index]!;
    const centred = word.x + word.width / 2 - size.width / 2;
    const x = Math.max(0, Math.min(centred, stage.width - size.width));
    const above = word.y - size.height - GAP;
    for (const y of onlyAbove ? [above] : [above, word.y + word.height + GAP]) {
      const spot = { x, y, ...size };
      if (y < 0 || y + size.height > stage.height) continue;
      if (taken.some((other) => overlap(spot, other))) continue;
      if (words.some((other, i) => i !== index && overlap(spot, other))) continue;
      taken.push(spot);
      return { x, y };
    }
    return null;
  });
}

function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
