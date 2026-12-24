import { describe, expect, it } from "vitest";
import { sceneTimeOf } from "./scene-time";

describe("sceneTimeOf", () => {
  it("keeps the game's own choice against the site and the device", () => {
    expect(sceneTimeOf("light", "dark", true)).toBe("light");
    expect(sceneTimeOf("dark", "light", false)).toBe("dark");
  });

  it("follows the site, then the device, while nothing was chosen", () => {
    expect(sceneTimeOf(null, "dark", false)).toBe("dark");
    expect(sceneTimeOf(null, "system", true)).toBe("dark");
    expect(sceneTimeOf("dusk", "system", false)).toBe("light");
  });
});
