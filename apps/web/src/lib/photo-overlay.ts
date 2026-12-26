import type { Box } from "./photo-match";

/** Width of a text in pixels at a font size of one pixel. */
export type Measure = (text: string) => number;

export interface Fit {
  fontSize: number;
  lines: string[];
  /** Turned a quarter clockwise: a column of vertical Japanese is too narrow for a line of words. */
  turned: boolean;
}

export const LINE_HEIGHT = 1.15;
/** Too small to read before a zoom, but whole: half a word says nothing at any zoom. */
const MIN_FONT = 3;
const MAX_FONT = 96;
/** From this height to width a box is a column of vertical writing. */
const COLUMN = 2.5;

/** Breaks a text into lines no wider than `width`; null when one of its words alone is wider. */
export function wrap(text: string, width: number, fontSize: number, measure: Measure): string[] | null {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (measure(word) * fontSize > width) return null;
    const longer = line ? `${line} ${word}` : word;
    if (measure(longer) * fontSize <= width) line = longer;
    else {
      lines.push(line);
      line = word;
    }
  }
  return line ? [...lines, line] : lines;
}

function largestFit(text: string, width: number, height: number, measure: Measure): Omit<Fit, "turned"> | null {
  for (let fontSize = Math.min(MAX_FONT, Math.floor(height / LINE_HEIGHT)); fontSize >= MIN_FONT; fontSize--) {
    const lines = wrap(text, width, fontSize, measure);
    if (lines && lines.length * fontSize * LINE_HEIGHT <= height) return { fontSize, lines };
  }
  return null;
}

/** The largest type in which a translation fits where the original stood. One that fits in no size gets the smallest. */
export function fitText(text: string, box: { width: number; height: number }, measure: Measure): Fit {
  const flat = largestFit(text, box.width, box.height, measure);
  const turned = box.height > box.width * COLUMN ? largestFit(text, box.height, box.width, measure) : null;
  if (turned && turned.fontSize > (flat?.fontSize ?? 0)) return { ...turned, turned: true };
  return { ...(flat ?? { fontSize: MIN_FONT, lines: [text] }), turned: false };
}

/** RGBA, row by row, as a canvas gives it. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export type Rgb = readonly [number, number, number];

export interface Ink {
  paper: Rgb;
  ink: Rgb;
}

const BLACK: Rgb = [17, 17, 17];
const WHITE: Rgb = [255, 255, 255];
// WCAG's floor for large type. Stricter would repaint common signs: white on road-sign green has 4.
const READABLE = 3;

function luminance([r, g, b]: Rgb): number {
  const part = (value: number) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The colours of a printed text: the paper is the shade most of its box has, the ink is what differs from it most,
 * weighed by how much of it there is, or the dark rim around a sign would win over its white letters.
 * An ink too close to the paper to read becomes black or white. `pixels` is RGBA, as a canvas gives it.
 */
export function inkOf(pixels: Uint8ClampedArray): Ink {
  // Shades 32 steps apart count as one: paper on a photo is never one exact colour.
  const shades = new Map<number, { count: number; sum: [number, number, number] }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const shade = shades.get(key) ?? { count: 0, sum: [0, 0, 0] };
    shade.count++;
    shade.sum[0] += r;
    shade.sum[1] += g;
    shade.sum[2] += b;
    shades.set(key, shade);
  }
  const ranked = [...shades.values()].sort((a, b) => b.count - a.count);
  if (ranked.length === 0) return { paper: WHITE, ink: BLACK };
  const mean = ({ count, sum }: { count: number; sum: [number, number, number] }): Rgb => [
    Math.round(sum[0] / count),
    Math.round(sum[1] / count),
    Math.round(sum[2] / count),
  ];
  const paper = mean(ranked[0]!);
  // A few stray pixels are noise or a neighbour's edge, not the letters.
  const enough = pixels.length / 4 / 100;
  const inks = ranked
    .filter((shade) => shade.count >= enough)
    .map((shade) => ({ colour: mean(shade), weight: (contrast(mean(shade), paper) - 1) * shade.count }));
  const ink = inks.sort((a, b) => b.weight - a.weight)[0]?.colour ?? paper;
  if (contrast(ink, paper) >= READABLE) return { paper, ink };
  return { paper, ink: contrast(BLACK, paper) >= contrast(WHITE, paper) ? BLACK : WHITE };
}

/** A little wider than the letters, so that no edge of the original shows around the translation. */
export function grown(box: Box, photo: { width: number; height: number }): Box {
  const letter = Math.min(box.width * photo.width, box.height * photo.height);
  // The model is less exact about where a line begins than about how tall it is.
  const [dx, dy] = [(letter * 0.3) / photo.width, (letter * 0.15) / photo.height];
  const x = Math.max(0, box.x - dx);
  const y = Math.max(0, box.y - dy);
  return { x, y, width: Math.min(1, box.x + box.width + dx) - x, height: Math.min(1, box.y + box.height + dy) - y };
}

/** Paper in uneven light still counts as clear up to this contrast; faint print does not. */
const CLEAR = 1.6;
/** How far a letter cut by the bottom edge is followed, as a share of the box: further down is the next line. */
const CUT_LETTER = 0.35;

export interface Room {
  /** Clear paper beside the box, in shares of the photo's width. */
  left: number;
  right: number;
  /** What to add at the bottom so that no letter is cut in half, in a share of the photo's height. */
  bottom: number;
}

/**
 * The space a translation may take around its original, read from the photo itself: the model names only the texts it
 * translates, so a price beside a dish is known to nobody but the pixels.
 */
export function roomAround(image: Pixels, box: Box, paper: Rgb): Room {
  const { data, width, height } = image;
  const [x0, x1] = [Math.floor(box.x * width), Math.min(width, Math.ceil((box.x + box.width) * width))];
  const [y0, y1] = [Math.floor(box.y * height), Math.min(height, Math.ceil((box.y + box.height) * height))];
  const clear = (x: number, y: number) => {
    const at = (y * width + x) * 4;
    return contrast([data[at]!, data[at + 1]!, data[at + 2]!], paper) < CLEAR;
  };
  const clearColumn = (x: number) => {
    for (let y = y0; y < y1; y++) if (!clear(x, y)) return false;
    return true;
  };
  const clearRow = (y: number) => {
    for (let x = x0; x < x1; x++) if (!clear(x, y)) return false;
    return true;
  };
  let left = x0;
  while (left > 0 && clearColumn(left - 1)) left--;
  let right = x1;
  while (right < width && clearColumn(right)) right++;
  const lowest = Math.min(height, y1 + Math.floor((y1 - y0) * CUT_LETTER));
  let bottom = y1;
  while (bottom < lowest && !clearRow(bottom)) bottom++;
  // A line's height is kept free of whatever stands next: glued to a price, a dish reads as one word with it.
  const gap = Math.round((y1 - y0) / 2);
  return {
    left: Math.max(0, x0 - left - gap) / width,
    right: Math.max(0, right - x1 - gap) / width,
    bottom: (bottom - y1) / height,
  };
}

/** Widens a box into the clear paper beside it until its text needs no more: to the right first, a centred one evenly. */
export function widened(box: Box, room: Room, needed: number, centred = false): Box {
  const extra = Math.max(0, needed - box.width);
  const first = Math.min(room.right, centred ? extra / 2 : extra);
  const left = Math.min(room.left, extra - first);
  const right = Math.min(room.right, extra - left);
  return { ...box, x: box.x - left, width: box.width + left + right };
}

/** How many lines the original had, from how much text stands in what shape. */
export function printedLines(text: string, box: { width: number; height: number }, measure: Measure): number {
  return Math.max(1, Math.round(Math.sqrt((measure(text) * LINE_HEIGHT * box.height) / box.width)));
}

/** A box cut at the top of the text below it: the places drift by a few pixels, and one patch must not hide another. */
export function above(box: Box, others: readonly Box[]): Box {
  let bottom = box.y + box.height;
  for (const other of others) {
    const beside = other.x >= box.x + box.width || other.x + other.width <= box.x;
    // From half the height up it is a drifted neighbour; higher, the two are on one line.
    if (!beside && other.y < bottom && other.y >= box.y + box.height / 2) bottom = other.y;
  }
  return { ...box, height: bottom - box.y };
}

const percent = (share: number) => `${share * 100}%`;
export const boxStyle = (box: Box) => ({
  left: percent(box.x),
  top: percent(box.y),
  width: percent(box.width),
  height: percent(box.height),
});
