import { describe, expect, it } from "vitest";
import { isInMenuItem, menuGroups } from "./nav-menu";

const pages = (progress: boolean, path = false) =>
  menuGroups({ progress, path }).map((group) => group.items.map((item) => item.page));

describe("the side menu", () => {
  it("holds study, then what is the learner's own, then the account", () => {
    expect(pages(true)).toEqual([
      ["translate", "dictionary", "review", "games", "learn"],
      ["monster", "friends", "progress"],
      ["settings", "plan"],
    ]);
  });

  it("leaves progress out while the feature is off", () => {
    expect(pages(false)[1]).toEqual(["monster", "friends"]);
  });

  it("shows one line for the Path and Progress, which are one page", () => {
    expect(pages(true, true)[1]).toEqual(["monster", "friends", "path"]);
    expect(pages(false, true)[1]).toEqual(["monster", "friends", "path"]);
    expect(isInMenuItem("path", "progress")).toBe(true);
    // Studying without a plan, the choice of one is reached from Progress.
    expect(isInMenuItem("progress", "path")).toBe(true);
  });

  it("calls the plan as this learner knows it", () => {
    const items = menuGroups({ progress: true, path: true, pathLabel: "web.short.title" }).flatMap(
      ({ items }) => items,
    );
    expect(items.find(({ page }) => page === "path")?.label).toBe("web.short.title");
  });

  it("gives every item its own icon", () => {
    const icons = menuGroups({ progress: true, path: true }).flatMap((group) => group.items.map((item) => item.icon));
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("keeps an item lit on the pages under it", () => {
    expect(isInMenuItem("friends", "words")).toBe(true);
    expect(isInMenuItem("friends", "friend")).toBe(true);
    expect(isInMenuItem("dictionary", "ask")).toBe(true);
    expect(isInMenuItem("learn", "grammar")).toBe(true);
    expect(isInMenuItem("settings", "plan")).toBe(false);
  });

  it("lights Games alone on a game, and the rest of learning alone elsewhere", () => {
    for (const page of ["games", "snake", "feed", "explain", "run", "lock"] as const) {
      expect(isInMenuItem("games", page)).toBe(true);
      expect(isInMenuItem("learn", page)).toBe(false);
    }
    for (const page of ["learn", "grammar", "kids"] as const) {
      expect(isInMenuItem("learn", page)).toBe(true);
      expect(isInMenuItem("games", page)).toBe(false);
    }
  });
});
