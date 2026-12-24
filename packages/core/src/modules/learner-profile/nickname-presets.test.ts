import { describe, expect, it } from "vitest";
import { getSupportedLangs } from "../i18n/index.js";
import { nicknamePresets, randomNicknames } from "./nickname-presets.js";
import { checkNickname } from "./rules.js";

describe("ready nicknames", () => {
  it.each(getSupportedLangs())("has more than a thousand different, valid names in %s", (lang) => {
    const names = nicknamePresets(lang);
    const keys = names.map((name) => {
      const check = checkNickname(name);
      return check.ok ? check.key : `refused: ${name}`;
    });
    expect(keys.filter((key) => key.startsWith("refused"))).toEqual([]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBeGreaterThan(1000);
    if (lang !== "en") expect(names).not.toEqual(nicknamePresets("en"));
  });

  it("offers different names at once, also at the end of the list", () => {
    for (const roll of [0, 0.999999]) expect(new Set(randomNicknames("ru", 6, () => roll)).size).toBe(6);
  });
});
