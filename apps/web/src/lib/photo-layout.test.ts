/**
 * Spec — which printed words read on into one another.
 *
 * 1. Columns side by side never share a phrase, even where the reader joined them into one line: a wide gap, or a
 *    narrow one that stands in the same place on several lines, parts them. So do a dot leader and a printed rule.
 * 2. A line stretched to fill its column stays whole, however wide its spaces are.
 * 3. Inside a column a phrase goes on over the end of a line, even where the reader tore the lines apart.
 * 4. It does not go on where the line was ended on purpose (a menu, a list, the end of a paragraph), over a wider
 *    space between lines, into print of another size, or from a line across two columns into one of them.
 * 5. All this holds on a photo that is not level.
 * 6. A number or a dash inside a phrase stays in it. A phrase never crosses a word that could not be read.
 */
import { describe, expect, it } from "vitest";
import { type ReadWord, readingOrder } from "./photo-layout";

const PHOTO = { width: 1000, height: 800 };
const LETTER = 10;
const PRINT = 20;

interface Piece {
  text: string;
  x: number;
  /** The space between its words. */
  space?: number;
  size?: number;
}

/** One line as the reader gives it: pieces of text at their places, "?" for a word it could not read. */
function line(y: number, pieces: Piece[], tilt = 0): ReadWord[] {
  return pieces.flatMap(({ text, x, space = 6, size = PRINT }) => {
    let left = x;
    return text.split(" ").map((word) => {
      const width = (word.length * LETTER * size) / PRINT;
      const top = y + (left + width / 2) * tilt;
      const box = {
        x: left / PHOTO.width,
        y: top / PHOTO.height,
        width: width / PHOTO.width,
        height: size / PHOTO.height,
      };
      left += width + space;
      return { text: word, box, confidence: word === "?" ? 5 : 90 };
    });
  });
}

/** What reads on, paragraph by paragraph. */
function read(...lines: ReadWord[][]): string[] {
  const paragraphs = new Map<number, string[]>();
  for (const { text, paragraph } of readingOrder(lines, PHOTO)) {
    paragraphs.set(paragraph, [...(paragraphs.get(paragraph) ?? []), text]);
  }
  return [...paragraphs.values()].map((words) => words.join(" "));
}

describe("columns side by side", () => {
  const cover = (tilt: number) => [
    line(
      100,
      [
        { text: "insights and specific advice cover", x: 20 },
        { text: "claim quality", x: 420 },
      ],
      tilt,
    ),
    line(130, [{ text: "crucial elements of success: goals,", x: 20 }], tilt),
    line(
      160,
      [
        { text: "management, culture and good teams", x: 20 },
        { text: "Plan the work", x: 420 },
      ],
      tilt,
    ),
  ];

  it("parts a narrow side column from the text beside it", () => {
    const expected = [
      "insights and specific advice cover crucial elements of success: goals, management, culture and good teams",
      "claim quality",
      "Plan the work",
    ];
    expect(read(...cover(0))).toEqual(expected);
    expect(read(...cover(0.05))).toEqual(expected);
    expect(read(...cover(-0.05))).toEqual(expected);
  });

  it("finds a gutter narrower than the spaces of a stretched line", () => {
    const rows = ["aaaa bbbb cccc", "dd ee ff gg", "hhhh iiii jjjj", "kk ll mm nn", "oooo pppp qqqq"];
    const lines = rows.map((text, i) => {
      const space = i % 2 ? 42 : 43;
      return line(100 + i * 30, [
        { text, x: 20, space },
        { text: "right side text", x: 246 },
      ]);
    });
    const [left, ...right] = read(...lines);
    expect(left).toBe(rows.join(" "));
    expect(right.join(" ")).toBe(rows.map(() => "right side text").join(" "));
  });

  it("parts the cells of a table and a dish from its price", () => {
    expect(
      read(
        line(100, [
          { text: "Tomato soup", x: 20 },
          { text: "5.50", x: 600 },
        ]),
      ),
    ).toEqual(["Tomato soup", "5.50"]);
    expect(read(line(100, [{ text: "Tomato soup ........ 5.50", x: 20 }]))).toEqual(["Tomato soup", "5.50"]);
    expect(
      read(
        line(100, [
          { text: "Mon", x: 20 },
          { text: "Tue", x: 200 },
          { text: "Wed", x: 380 },
        ]),
      ),
    ).toEqual(["Mon", "Tue", "Wed"]);
  });

  it("parts columns with a rule between them", () => {
    const lines = [100, 130, 160].map((y) =>
      line(y, [
        { text: "left side", x: 20 },
        { text: "|", x: 125 },
        { text: "right side", x: 150 },
      ]),
    );
    expect(read(...lines)).toEqual(["left side left side left side", "right side right side right side"]);
  });
});

describe("one column", () => {
  it("keeps a stretched line whole", () => {
    expect(read(line(100, [{ text: "to make every mistake", x: 20, space: 45 }]))).toEqual(["to make every mistake"]);
  });

  it("keeps stretched lines whole where their spaces fall one under another", () => {
    const lines = [100, 130, 160].map((y) => line(y, [{ text: "from others who already", x: 20, space: 28 }]));
    expect(read(...lines)).toEqual([Array(3).fill("from others who already").join(" ")]);
  });

  it("reads on over the end of a line, each line a paragraph of the reader's or not", () => {
    expect(
      read(line(100, [{ text: "I always look forward", x: 20 }]), line(130, [{ text: "to seeing you", x: 20 }])),
    ).toEqual(["I always look forward to seeing you"]);
  });

  it("reads on past a word the reader boxed too tall", () => {
    const first = line(100, [{ text: "Clarify a shared", x: 20 }]);
    first[0]!.box.height *= 2;
    expect(read(first, line(130, [{ text: "vision of it all", x: 20 }]))).toEqual([
      "Clarify a shared vision of it all",
    ]);
  });

  it("puts the halves of a broken word together, whatever room was left", () => {
    expect(read(line(100, [{ text: "infor-", x: 20 }]), line(130, [{ text: "mation for everybody", x: 20 }]))).toEqual([
      "infor- mation for everybody",
    ]);
  });

  it("stops where a line was ended on purpose", () => {
    expect(
      read(line(100, [{ text: "Tomato soup", x: 20 }]), line(130, [{ text: "Grilled salmon with rice", x: 20 }])),
    ).toEqual(["Tomato soup", "Grilled salmon with rice"]);
  });

  it("does not read a heading on into the text, nor a line far below", () => {
    expect(read(line(100, [{ text: "Goals", x: 20, size: 40 }]), line(150, [{ text: "first steps", x: 20 }]))).toEqual([
      "Goals",
      "first steps",
    ]);
    expect(read(line(100, [{ text: "one line", x: 20 }]), line(200, [{ text: "another", x: 20 }]))).toEqual([
      "one line",
      "another",
    ]);
  });

  it("stops where the next line stands further away than the lines around", () => {
    const lines = [100, 125, 169, 194].map((y) => line(y, [{ text: "full line", x: 20 }]));
    expect(read(...lines)).toEqual(["full line full line", "full line full line"]);
  });

  it("does not guess which of two columns a line above them reads on into", () => {
    expect(
      read(
        line(100, [{ text: "a line across both of the columns", x: 20 }]),
        line(130, [
          { text: "left", x: 20 },
          { text: "right", x: 250 },
        ]),
      ),
    ).toEqual(["a line across both of the columns", "left", "right"]);
  });
});

describe("inside a phrase", () => {
  it("keeps numbers and dashes", () => {
    expect(read(line(100, [{ text: "wait 5 minutes — please", x: 20 }]))).toEqual(["wait 5 minutes — please"]);
  });

  it("ends at a word that could not be read", () => {
    expect(read(line(100, [{ text: "wait ? minutes", x: 20 }]))).toEqual(["wait", "minutes"]);
  });

  it("reads nothing on an empty photo", () => {
    expect(readingOrder([], PHOTO)).toEqual([]);
    expect(readingOrder([[]], PHOTO)).toEqual([]);
  });
});
