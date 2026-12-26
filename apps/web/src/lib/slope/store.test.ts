import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSlope, rememberRide, saveSlope } from "./store";

function storage(value: string | null) {
  const kept = { value };
  vi.stubGlobal("localStorage", {
    getItem: () => kept.value,
    setItem: (_: string, next: string) => {
      kept.value = next;
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("what the slope remembers", () => {
  it("begins with the skier, no level chosen, and comes back as it was saved", () => {
    storage(null);
    expect(loadSlope()).toMatchObject({ kind: "phrasal", level: null, known: {} });
    const settings = {
      ...loadSlope(),
      kind: "collocation" as const,
      level: "B2" as const,
      known: { "c-bus": { good: 1, due: 9 } },
    };
    saveSlope(settings);
    expect(loadSlope()).toEqual(settings);
  });

  it("starts afresh from a broken record or an unknown choice", () => {
    storage("{oops");
    expect(loadSlope().level).toBeNull();
    storage('{"level":"Z9","kind":"sledge"}');
    expect(loadSlope()).toMatchObject({ kind: "phrasal", level: null });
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
    storage(null);
    saveSlope({ ...loadSlope(), known });
    expect(Object.keys(loadSlope().known)).toEqual(Object.keys(known));
  });
});
