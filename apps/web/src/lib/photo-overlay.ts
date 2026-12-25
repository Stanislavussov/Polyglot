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
/** Smaller than this nobody reads it; the text is in the list under the photo. */
const MIN_FONT = 6;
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

const percent = (share: number) => `${share * 100}%`;
export const boxStyle = (box: Box) => ({
  left: percent(box.x),
  top: percent(box.y),
  width: percent(box.width),
  height: percent(box.height),
});
