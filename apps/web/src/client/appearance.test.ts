import { describe, expect, it, vi } from "vitest";
import { keptIn } from "../../test/client-of";
import { createAppearance, sceneTimeOf } from "./appearance";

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

describe("the look of the app", () => {
  it("puts a theme on at once, and gives a game its own time of day for good", () => {
    const storage = keptIn(new Map());
    const look = { theme: () => "dark" as const, wear: vi.fn(), deviceIsDark: () => false, deviceIsCalm: () => false };
    const first = createAppearance({ look, storage });
    first.pickTheme("light");
    expect(look.wear).toHaveBeenCalledWith("light");
    first.refreshScene();
    expect(first.get()).toEqual({ theme: "light", scene: "dark" });
    first.pickScene("light");
    const later = createAppearance({ look, storage });
    later.refreshScene();
    expect(later.get().scene).toBe("light");
  });
});
