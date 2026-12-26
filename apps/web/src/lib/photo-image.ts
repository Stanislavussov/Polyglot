import type { Box } from "./photo-match";
import {
  above,
  fitText,
  grown,
  type Ink,
  inkOf,
  LINE_HEIGHT,
  type Measure,
  type Pixels,
  printedLines,
  type Room,
  roomAround,
  widened,
} from "./photo-overlay";
import type { PhotoBlock } from "./types";

/** What is read off a photo to draw over it. */
export interface Picture {
  width: number;
  height: number;
  /** Of a part, or of the whole photo; null where the device cannot tell. */
  pixels: (part?: { x: number; y: number; width: number; height: number }) => Pixels | null;
}

/** How far from the middle of the photo a text may be and still be a centred one. */
const CENTRED = 0.04;

interface PlacedBlock extends Ink {
  key: number;
  text: string;
  original: string;
  box: Box;
  room: Room;
}

/** Paper and ink of each block whose place is known: slow, so once for a photo and not at every change of size. */
export function placedBlocks(photo: Picture, blocks: readonly PhotoBlock[]): PlacedBlock[] {
  const image = blocks.length > 0 ? photo.pixels() : null;
  if (!image) return [];
  return blocks.flatMap((block, key) => {
    if (!block.box) return [];
    const { x, y, width, height } = block.box;
    const side = (share: number, whole: number) => Math.max(1, Math.round(share * whole));
    const part = photo.pixels({
      x: Math.floor(x * photo.width),
      y: Math.floor(y * photo.height),
      width: side(width, photo.width),
      height: side(height, photo.height),
    });
    if (!part) return [];
    const colours = inkOf(part.data);
    const box = grown(block.box, photo);
    const room = roomAround(image, box, colours.paper);
    return [
      {
        key,
        text: block.translation,
        original: block.text,
        box: { ...box, height: box.height + room.bottom },
        room,
        ...colours,
      },
    ];
  });
}

export interface DrawnBlock extends Ink {
  key: number;
  text: string;
  box: Box;
  fontSize: number;
  centred: boolean;
  /** A column of vertical writing. */
  turned: boolean;
}

/** The translations as they stand over a photo shown `width` pixels wide. */
export function drawnBlocks(
  photo: Picture,
  placed: readonly PlacedBlock[],
  width: number,
  measure: Measure,
): DrawnBlock[] {
  if (width === 0) return [];
  const height = (width * photo.height) / photo.width;
  const boxes = placed.map(({ box }) => box);
  return placed.map(({ key, text, original, box, room, paper, ink }) => {
    const printed = above(box, boxes);
    const middle = Math.abs(printed.x + printed.width / 2 - 0.5) < CENTRED;
    // Wide enough for one line as tall as the original; a paragraph has its width already.
    const line = (printed.height * height) / LINE_HEIGHT;
    const size = { width: printed.width * width, height: printed.height * height };
    const oneLine = printedLines(original, size, measure) === 1;
    const place = oneLine ? widened(printed, room, (measure(text) * line) / width, middle) : printed;
    const { lines, fontSize, turned } = fitText(text, { width: place.width * width, height: size.height }, measure);
    const centred = turned || (lines.length === 1 && middle);
    return { key, text: lines.join("\n"), box: place, fontSize, centred, turned, paper, ink };
  });
}
