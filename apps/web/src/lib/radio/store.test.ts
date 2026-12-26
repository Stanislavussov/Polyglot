import { afterEach, describe, expect, it, vi } from "vitest";
import { loadRadio, saveRadio } from "./store";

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

describe("what the radio remembers", () => {
  it("begins with sound and no level chosen, and comes back as it was saved", () => {
    storage(null);
    expect(loadRadio()).toEqual({ level: null, sound: true, known: {} });
    const settings = { level: "B2" as const, sound: false, known: { "b2-14": { good: 1, due: 9 } } };
    saveRadio(settings);
    expect(loadRadio()).toEqual(settings);
  });

  it("starts afresh from a broken record or an unknown level", () => {
    storage("{");
    expect(loadRadio().level).toBeNull();
    storage('{"level":"Z9"}');
    expect(loadRadio().level).toBeNull();
  });
});
