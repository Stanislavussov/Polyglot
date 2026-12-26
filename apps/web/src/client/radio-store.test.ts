import { describe, expect, it } from "vitest";
import { keptIn } from "../../test/client-of";
import type { DeviceStorage } from "./ports";
import { loadRadio, saveRadio } from "./radio-store";

let kept: Map<string, string>;
let storage: DeviceStorage;
const holding = (value: string | null) => {
  kept = new Map(value === null ? [] : [[KEY, value]]);
  storage = keptIn(kept);
};

const KEY = "polyglot.radio";

describe("what the radio remembers", () => {
  it("begins with sound and no level chosen, and comes back as it was saved", () => {
    holding(null);
    expect(loadRadio(storage)).toEqual({ level: null, sound: true, known: {} });
    const settings = { level: "B2" as const, sound: false, known: { "b2-14": { good: 1, due: 9 } } };
    saveRadio(storage, settings);
    expect(loadRadio(storage)).toEqual(settings);
  });

  it("starts afresh from a broken record or an unknown level", () => {
    holding("{");
    expect(loadRadio(storage).level).toBeNull();
    holding('{"level":"Z9"}');
    expect(loadRadio(storage).level).toBeNull();
  });
});
