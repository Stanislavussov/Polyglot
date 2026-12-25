import type { Box, PrintedWord } from "./photo-match";
import type { PlacedWord } from "./photo-selection";

/** What the reader makes of one printed word. */
export interface ReadWord extends PrintedWord {
  confidence: number;
}

/** Below this the reader is guessing at a stain or a drawing. */
const MIN_CONFIDENCE = 30;

// All distances are in heights of the print around them, so small and large print are judged alike.
/** A gap this wide, among narrower ones, parts two columns, or a dish and its price. */
const WIDE_GAP = 2;
/** No line stretched to fill its column has a gap like this. */
const HUGE_GAP = 4;
const WIDER_THAN_USUAL = 2;
/** The narrowest space between two columns. In a stretched line the spaces between words can be wider. */
const GUTTER_GAP = 0.8;
/** Words that begin the same column are this well aligned. */
const ALIGNED = 0.5;
/** Aligned gaps on this many lines are no accident: fewer lines when the gaps are wider than the spaces beside them. */
const GUTTER_LINES = 5;
const WIDE_GUTTER_LINES = 3;
const WIDE_GUTTER_GAP = 1.2;
/** How far down the next line of a gutter may be: the items of a side column stand apart. */
const GUTTER_REACH = 6;
/** From the middle of a line to the middle of the next one in the same paragraph. */
const NEXT_LINE = 2.2;
/** Set further apart than the lines around by this much, two lines are two paragraphs. */
const APART = 1.6;
/** A line without tall letters looks a little smaller than the next one in the same print; a heading is larger still. */
const SAME_PRINT = 1.5;
/** Lines around the one looked at that tell how wide its column is: on a slanted photo far lines tell nothing. */
const COLUMN_WINDOW = 4;

interface LaidWord extends ReadWord {
  left: number;
  right: number;
  middle: number;
  height: number;
}

interface Line {
  words: LaidWord[];
  left: number;
  right: number;
  middle: number;
  /** Of the print, not of the box around the line. */
  height: number;
}

interface Gap {
  line: Line;
  /** The gap is before this word. */
  before: number;
  left: number;
  right: number;
  size: number;
}

/**
 * The lines the reader found, as one list of words in reading order. The reader joins what stands side by side into one
 * line, and tears a column beside another into lines of their own, so columns and paragraphs are found anew from where
 * the words stand. Numbers and signs stay: a phrase taken over them must keep them. A word that could not be read ends
 * the paragraph, or a phrase over it would silently lose a word.
 */
export function readingOrder(
  lines: readonly (readonly ReadWord[])[],
  photo: { width: number; height: number },
): PlacedWord[] {
  const placed: PlacedWord[] = [];
  let line = 0;
  let paragraph = 0;
  for (const lined of paragraphsOf(cutAtColumns(layOut(lines, photo)))) {
    paragraph++;
    for (const { words } of lined) {
      line++;
      for (const { text, box, confidence } of words) {
        if (confidence < MIN_CONFIDENCE) paragraph++;
        else placed.push({ text, box, line, paragraph });
      }
    }
  }
  return placed;
}

/** The words where they would stand had the page been photographed level. */
function layOut(lines: readonly (readonly ReadWord[])[], photo: { width: number; height: number }): Line[] {
  const centre = ({ x, y, width, height }: Box) => ({
    x: (x + width / 2) * photo.width,
    y: (y + height / 2) * photo.height,
  });
  const slopes = lines.flatMap((words) => {
    if (words.length < 3) return [];
    const from = centre(words[0]!.box);
    const to = centre(words.at(-1)!.box);
    return to.x > from.x ? [(to.y - from.y) / (to.x - from.x)] : [];
  });
  const angle = Math.atan(middleOf(slopes) ?? 0);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return lines
    .filter((words) => words.length > 0)
    .map((words) =>
      lineOf(
        words.map((word) => {
          const { x, y } = centre(word.box);
          const across = x * cos + y * sin;
          const half = (word.box.width * photo.width) / 2;
          return {
            ...word,
            left: across - half,
            right: across + half,
            middle: y * cos - x * sin,
            height: word.box.height * photo.height,
          };
        }),
      ),
    );
}

function lineOf(words: LaidWord[]): Line {
  return {
    words,
    left: words[0]!.left,
    right: words.at(-1)!.right,
    middle: middleOf(words.map(({ middle }) => middle))!,
    // Not the tallest: the reader sometimes boxes a word with a piece of the line above.
    height: middleOf(words.map(({ height }) => height))!,
  };
}

function middleOf(values: readonly number[]): number | undefined {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

/** A dot leader, the rule between two columns: they fill the gap, and the gap is still there. A dash belongs to the sentence. */
const isSign = ({ text }: PrintedWord) => !/[\p{L}\p{N}]|^[-‐–—]$/u.test(text);

function gapsOf(line: Line): Gap[] {
  const gaps: Gap[] = [];
  let previous: LaidWord | null = null;
  line.words.forEach((word, before) => {
    if (isSign(word)) return;
    if (previous) {
      gaps.push({
        line,
        before,
        left: previous.right,
        right: word.left,
        size: (word.left - previous.right) / line.height,
      });
    }
    previous = word;
  });
  return gaps;
}

/** Gutters first: how wide the spaces of a line are can only be told once the column beside it is off. */
function cutAtColumns(lines: readonly Line[]): Line[] {
  const gaps = new Map(lines.map((line) => [line, gapsOf(line)]));
  const gutters = guttersOf(lines, gaps);
  return lines
    .flatMap((line) =>
      cutAt(
        line,
        gaps.get(line)!.filter((gap) => gutters.has(gap)),
      ),
    )
    .flatMap((line) => {
      const own = gapsOf(line);
      return cutAt(
        line,
        own.filter((gap) => isWide(gap, own)),
      );
    });
}

function cutAt(line: Line, gaps: readonly Gap[]): Line[] {
  return [0, ...gaps.map(({ before }) => before)].map((from, i) => {
    const words = line.words.slice(from, gaps[i]?.before);
    // What filled the gap belongs to neither side.
    if (i < gaps.length) while (words.length > 1 && isSign(words.at(-1)!)) words.pop();
    return lineOf(words);
  });
}

/** Wide by itself, and not because the whole line is stretched to fill its column. */
function isWide(gap: Gap, all: readonly Gap[]): boolean {
  return gap.size >= HUGE_GAP || (gap.size >= WIDE_GAP && gap.size >= usualBeside(gap, all) * WIDER_THAN_USUAL);
}

/** The usual space between the other words of the line. */
const usualBeside = (gap: Gap, all: readonly Gap[]): number =>
  middleOf(all.filter((other) => other !== gap).map(({ size }) => size)) ?? 0;

const average = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Gaps standing one under another, with words that begin at the same place after them, and nothing printed across. */
function guttersOf(lines: readonly Line[], gaps: ReadonlyMap<Line, Gap[]>): Set<Gap> {
  const down = [...lines].sort((a, b) => a.middle - b.middle);
  const gutters = new Set<Gap>();
  down.forEach((line, at) => {
    for (const gap of gaps.get(line)!) {
      if (gap.size < GUTTER_GAP || gutters.has(gap)) continue;
      const run = gutterFrom(gap, down.slice(at + 1), gaps);
      const size = average(run.map((one) => one.size));
      const usual = average(run.map((one) => usualBeside(one, gaps.get(one.line)!)));
      // In a stretched column the spaces of a few lines do fall one under another.
      const standsOut = size >= WIDE_GUTTER_GAP && size >= usual * WIDER_THAN_USUAL;
      if (run.length < (standsOut ? WIDE_GUTTER_LINES : GUTTER_LINES)) continue;
      for (const one of run) gutters.add(one);
    }
  });
  return gutters;
}

function gutterFrom(top: Gap, below: readonly Line[], gaps: ReadonlyMap<Line, Gap[]>): Gap[] {
  const run = [top];
  let { left, right } = top;
  for (const line of below) {
    const last = run.at(-1)!;
    const print = last.line.height;
    if (line.middle - last.line.middle > GUTTER_REACH * print) break;
    const next = gaps
      .get(line)!
      .find((gap) => gap.size >= GUTTER_GAP && Math.abs(gap.right - last.right) <= ALIGNED * print && gap.left < right);
    if (next) {
      run.push(next);
      left = Math.max(left, next.left);
      right = Math.min(right, next.right);
    } else if (line.words.some((word) => word.left < right - ALIGNED * print && word.right > left + ALIGNED * print))
      break;
  }
  return run;
}

/** Lines that read on into one another. */
function paragraphsOf(lines: readonly Line[]): Line[][] {
  const next = new Map<Line, Line>();
  const continued = new Set<Line>();
  for (const line of lines) {
    const below = nearest(line, lines, 1);
    // Beside a line across two columns nobody can tell which of the two it reads on into.
    if (below.length !== 1 || nearest(below[0]!, lines, -1).length !== 1) continue;
    const follower = below[0]!;
    if (nearest(follower, lines, -1)[0] !== line) continue;
    if (Math.max(line.height, follower.height) > SAME_PRINT * Math.min(line.height, follower.height)) continue;
    next.set(line, follower);
    continued.add(follower);
  }
  return lines
    .filter((line) => !continued.has(line))
    .flatMap((first) => {
      const column = [first];
      for (let line = next.get(first); line; line = next.get(line)) column.push(line);
      return cutWhereEnded(column);
    });
}

/** The closest line below (1) or above (-1), with every other that stands beside it. */
function nearest(line: Line, lines: readonly Line[], side: 1 | -1): Line[] {
  const away = (other: Line) => (other.middle - line.middle) * side;
  const near = lines.filter(
    (other) =>
      other !== line &&
      other.left < line.right &&
      line.left < other.right &&
      away(other) > line.height / 2 &&
      away(other) <= NEXT_LINE * Math.max(line.height, other.height),
  );
  const closest = Math.min(...near.map(away));
  return near.filter((other) => away(other) - closest < line.height / 2);
}

function cutWhereEnded(column: readonly Line[]): Line[][] {
  const paragraphs: Line[][] = [];
  column.forEach((line, i) => {
    const before = column[i - 1];
    if (!before || wasEnded(before, line, column.slice(Math.max(0, i - COLUMN_WINDOW), i + COLUMN_WINDOW)))
      paragraphs.push([]);
    paragraphs.at(-1)!.push(line);
  });
  return paragraphs;
}

function wasEnded(line: Line, next: Line, around: readonly Line[]): boolean {
  if (/\p{L}[-‐­¬]$/u.test(line.words.at(-1)!.text)) return false;
  const steps = around.slice(1).map((other, i) => other.middle - around[i]!.middle);
  if (next.middle - line.middle > APART * Math.min(...steps)) return true;
  // Room left for the word that begins the next line: a menu, a list, a table, the end of a paragraph.
  const edge = Math.max(...around.map(({ right }) => right));
  const first = next.words[0]!;
  // One height for the space between the words and for the edge of a photo that is not quite level.
  return line.right + line.height + (first.right - first.left) < edge;
}
