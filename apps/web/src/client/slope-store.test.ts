import { describe, expect, it } from "vitest";
import { keptIn } from "../../test/client-of";
import type { DeviceStorage } from "./ports";
import { loadSlope, rememberRide, saveSlope } from "./slope-store";

let kept: Map<string, string>;
let storage: DeviceStorage;
const holding = (value: string | null) => {
  kept = new Map(value === null ? [] : [[KEY, value]]);
  storage = keptIn(kept);
};

const KEY = "polyglot.slope";

describe("what the slope remembers", () => {
  it("begins with the skier, no level chosen, and comes back as it was saved", () => {
    holding(null);
    expect(loadSlope(storage)).toMatchObject({ kind: "phrasal", level: null, known: {} });
    const settings = {
      ...loadSlope(storage),
      kind: "collocation" as const,
      level: "B2" as const,
      known: { "c-bus": { good: 1, due: 9 } },
    };
    saveSlope(storage, settings);
    expect(loadSlope(storage)).toEqual(settings);
  });

  it("starts afresh from a broken record or an unknown choice", () => {
    holding("{oops");
    expect(loadSlope(storage).level).toBeNull();
    holding('{"level":"Z9","kind":"sledge"}');
    expect(loadSlope(storage)).toMatchObject({ kind: "phrasal", level: null });
  });
  it("keeps the pairs in the order they were last ridden with, through a save too", () => {
    const old = { "c-tv": { good: 2, due: 90 }, "c-film": { good: 1, due: 104 }, "c-match": { good: 1, due: 104 } };
    const known = rememberRide(
      old,
      new Map([
        ["c-tv", true],
        ["c-film", true],
        ["c-chess", false],
      ]),
      100,
    );
    expect(Object.keys(known)).toEqual(["c-match", "c-tv", "c-film", "c-chess"]);
    expect(known["c-film"]).toEqual(old["c-film"]);
    holding(null);
    saveSlope(storage, { ...loadSlope(storage), known });
    expect(Object.keys(loadSlope(storage).known)).toEqual(Object.keys(known));
  });
});
