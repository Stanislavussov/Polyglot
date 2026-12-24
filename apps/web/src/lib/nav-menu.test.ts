import { describe, expect, it } from "vitest";
import { isInMenuItem, menuGroups } from "./nav-menu";

const pages = (progress: boolean) => menuGroups(progress).map((group) => group.items.map((item) => item.page));

describe("the side menu", () => {
  it("holds study, then what is the learner's own, then the account", () => {
    expect(pages(true)).toEqual([
      ["translate", "dictionary", "review", "learn"],
      ["monster", "friends", "progress"],
      ["settings", "plan"],
    ]);
  });

  it("leaves progress out while the feature is off", () => {
    expect(pages(false)[1]).toEqual(["monster", "friends"]);
  });

  it("gives every item its own icon", () => {
    const icons = menuGroups(true).flatMap((group) => group.items.map((item) => item.icon));
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("keeps an item lit on the pages under it", () => {
    expect(isInMenuItem("friends", "words")).toBe(true);
    expect(isInMenuItem("friends", "friend")).toBe(true);
    expect(isInMenuItem("dictionary", "ask")).toBe(true);
    expect(isInMenuItem("learn", "snake")).toBe(true);
    expect(isInMenuItem("settings", "plan")).toBe(false);
  });
});
