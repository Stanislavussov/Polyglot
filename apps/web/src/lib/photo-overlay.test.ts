/**
 * Spec — drawing a translation where the original text stands on a photo.
 *
 * 1. The translation takes the largest type in which all its lines fit the box; a longer one is smaller, never cut.
 * 2. In a tall narrow box (vertical writing) it is turned on its side when that lets it be larger.
 * 3. A text that fits in no size keeps the smallest one, whole.
 * 4. Paper and ink are taken from the photo; an ink too faint to read becomes black or white.
 */
import { describe, expect, it } from "vitest";
import {
  above,
  contrast,
  fitText,
  grown,
  inkOf,
  LINE_HEIGHT,
  type Measure,
  printedLines,
  roomAround,
  widened,
  wrap,
} from "./photo-overlay";

/** Every letter half as wide as it is tall. */
const measure: Measure = (text) => text.length * 0.5;

describe("fitText", () => {
  it("fills the box with one line when it is short", () => {
    expect(fitText("Выход", { width: 400, height: 46 }, measure)).toEqual({
      fontSize: 40,
      lines: ["Выход"],
      turned: false,
    });
  });

  it("wraps and shrinks a longer text so that all of it is inside", () => {
    const box = { width: 200, height: 60 };
    const text = "Пожалуйста, снимите обувь перед входом";
    const fit = fitText(text, box, measure);
    expect(fit.lines.length).toBeGreaterThan(1);
    expect(fit.lines.join(" ")).toBe(text);
    expect(fit.lines.length * fit.fontSize * LINE_HEIGHT).toBeLessThanOrEqual(box.height);
    for (const line of fit.lines) expect(measure(line) * fit.fontSize).toBeLessThanOrEqual(box.width);
  });

  it("turns a line along a column of vertical writing", () => {
    expect(fitText("Рекомендуемые блюда", { width: 40, height: 500 }, measure).turned).toBe(true);
    expect(fitText("Рекомендуемые блюда", { width: 500, height: 40 }, measure).turned).toBe(false);
  });

  it("never cuts what fits in no size", () => {
    expect(fitText("Достопримечательности", { width: 12, height: 8 }, measure).lines).toEqual([
      "Достопримечательности",
    ]);
  });
});

it("wrap refuses a width narrower than a word", () => {
  expect(wrap("a verylongword", 20, 10, measure)).toBeNull();
});

const paint = (...parts: [count: number, rgb: [number, number, number]][]) =>
  new Uint8ClampedArray(parts.flatMap(([count, rgb]) => Array.from({ length: count }, () => [...rgb, 255]).flat()));

describe("inkOf", () => {
  it("takes the paper and the ink of the sign", () => {
    expect(inkOf(paint([80, [30, 80, 140]], [20, [250, 250, 250]]))).toEqual({
      paper: [30, 80, 140],
      ink: [250, 250, 250],
    });
  });

  it("keeps the white letters of a green sign, whatever dark rim is around it", () => {
    const sign = paint([75, [0, 135, 85]], [20, [250, 250, 250]], [5, [10, 10, 10]]);
    expect(inkOf(sign).ink).toEqual([250, 250, 250]);
  });

  it("does not take a few stray pixels for ink", () => {
    expect(inkOf(paint([900, [240, 240, 240]], [95, [150, 20, 20]], [5, [0, 0, 0]])).ink).toEqual([150, 20, 20]);
  });

  it("makes a faint ink readable", () => {
    for (const paper of [
      [200, 200, 190],
      [60, 60, 70],
    ] as [number, number, number][]) {
      const colours = inkOf(paint([80, paper], [20, [paper[0] + 30, paper[1] + 30, paper[2] + 30]]));
      expect(contrast(colours.ink, colours.paper)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("has an answer for an empty box", () => {
    expect(contrast(inkOf(new Uint8ClampedArray()).ink, inkOf(new Uint8ClampedArray()).paper)).toBeGreaterThan(4.5);
  });
});

describe("roomAround", () => {
  const PAPER: [number, number, number] = [240, 235, 220];
  /** A 100 by 50 page with ink where `inked` says. */
  const page = (inked: (x: number, y: number) => boolean) => {
    const pixels = Array.from({ length: 5000 }, (_, i) =>
      inked(i % 100, Math.floor(i / 100)) ? [20, 20, 20, 255] : [...PAPER, 255],
    );
    return { data: new Uint8ClampedArray(pixels.flat()), width: 100, height: 50 };
  };
  const box = { x: 0.1, y: 0.2, width: 0.3, height: 0.2 };

  it("ends before the price on the same line, and is not stopped by the line below", () => {
    const room = roomAround(
      page((x, y) => (x >= 80 && y < 20) || y >= 30),
      box,
      PAPER,
    );
    expect(room.right).toBeCloseTo(0.35);
    expect(room.left).toBeCloseTo(0.05);
    expect(room.bottom).toBe(0);
  });

  it("follows a letter that the bottom edge cuts", () => {
    expect(
      roomAround(
        page((x, y) => x === 20 && y < 22),
        box,
        PAPER,
      ).bottom,
    ).toBeCloseTo(0.04);
  });

  it("gives a text only as much as it needs, on the right first", () => {
    const room = { left: 0.05, right: 0.35, bottom: 0 };
    expect(widened(box, room, 0.4)).toMatchObject({ x: 0.1, width: expect.closeTo(0.4) });
    expect(widened(box, room, 2)).toMatchObject({ x: expect.closeTo(0.05), width: expect.closeTo(0.7) });
    expect(widened(box, room, 0.1)).toEqual(box);
    expect(widened(box, room, 0.36, true)).toMatchObject({ x: expect.closeTo(0.07), width: expect.closeTo(0.36) });
  });
});

it("printedLines tells a paragraph from a line", () => {
  expect(printedLines("a".repeat(20), { width: 200, height: 20 }, measure)).toBe(1);
  expect(printedLines("a".repeat(120), { width: 200, height: 35 }, measure)).toBe(3);
});

it("above ends a box where the next text begins, and leaves one beside it alone", () => {
  const box = { x: 0.1, y: 0.1, width: 0.4, height: 0.1 };
  expect(above(box, [box, { ...box, y: 0.18 }]).height).toBeCloseTo(0.08);
  expect(above(box, [{ ...box, x: 0.6, y: 0.18 }]).height).toBeCloseTo(0.1);
});

it("grown widens a box and stays on the photo", () => {
  const box = grown({ x: 0, y: 0.5, width: 0.5, height: 0.1 }, { width: 1000, height: 1000 });
  expect(box.x).toBe(0);
  expect(box.y).toBeCloseTo(0.485);
  expect(box.width).toBeCloseTo(0.53);
  expect(box.height).toBeCloseTo(0.13);
});
