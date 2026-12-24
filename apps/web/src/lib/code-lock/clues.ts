export const CODE_LENGTH = 3;

/** The places of a code, counted from the left. */
export type Place = 0 | 1 | 2;

/** One thing said about the code. Every kind trains its own piece of the language, see `LEVEL_KINDS`. */
export type Clue =
  | { kind: "is"; place: Place; digit: number }
  | { kind: "has"; digit: number }
  | { kind: "hasNot"; digit: number }
  | { kind: "sum"; total: number }
  | { kind: "parity"; place: Place; even: boolean }
  /** Two neighbouring digits read as one number, from ten up. */
  | { kind: "pair"; end: "first" | "last"; value: number }
  | { kind: "compare"; place: Place; than: Place; greater: boolean }
  | { kind: "twice"; place: Place; than: Place }
  | { kind: "more"; place: Place; than: Place; by: number }
  | { kind: "same"; place: Place; than: Place }
  | { kind: "either"; place: Place; digits: readonly [number, number] }
  | { kind: "neither"; place: Place; digits: readonly [number, number] }
  /** Both ends are left out: greater than `above`, less than `below`. */
  | { kind: "range"; place: Place; above: number; below: number }
  | { kind: "largest"; place: Place }
  | { kind: "onlyParity"; even: boolean }
  | { kind: "different" };

export type ClueKind = Clue["kind"];
export type Code = readonly number[];

export function holds(clue: Clue, code: Code): boolean {
  const at = (place: Place): number => code[place] ?? 0;
  switch (clue.kind) {
    case "is":
      return at(clue.place) === clue.digit;
    case "has":
      return code.includes(clue.digit);
    case "hasNot":
      return !code.includes(clue.digit);
    case "sum":
      return code.reduce((sum, digit) => sum + digit, 0) === clue.total;
    case "parity":
      return (at(clue.place) % 2 === 0) === clue.even;
    case "pair":
      return (clue.end === "first" ? at(0) * 10 + at(1) : at(1) * 10 + at(2)) === clue.value;
    case "compare":
      return clue.greater ? at(clue.place) > at(clue.than) : at(clue.place) < at(clue.than);
    case "twice":
      return at(clue.place) === at(clue.than) * 2;
    case "more":
      return at(clue.place) === at(clue.than) + clue.by;
    case "same":
      return at(clue.place) === at(clue.than);
    case "either":
      return clue.digits.includes(at(clue.place));
    case "neither":
      return !clue.digits.includes(at(clue.place));
    case "range":
      return at(clue.place) > clue.above && at(clue.place) < clue.below;
    case "largest":
      return code.every((digit, place) => place === clue.place || digit < at(clue.place));
    case "onlyParity":
      return code.filter((digit) => (digit % 2 === 0) === clue.even).length === 1;
    case "different":
      return new Set(code).size === code.length;
  }
}
