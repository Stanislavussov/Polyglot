import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSlope, saveSlope } from "./store";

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
});
