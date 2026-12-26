import { beforeEach, expect, it } from "vitest";
import { SIDEBAR_DEFAULT } from "../lib/sidebar-width";
import { createPageTitles } from "./page-titles";
import type { DeviceStorage } from "./ports";
import { createSidebar } from "./sidebar";

let kept: Map<string, string>;
const storage: DeviceStorage = {
  get: (key) => kept.get(key) ?? null,
  set: (key, value) => (value === null ? kept.delete(key) : Boolean(kept.set(key, value))),
};
beforeEach(() => {
  kept = new Map();
});

it("keeps the menu as wide as it was pulled, and folded", () => {
  const sidebar = createSidebar({ storage });
  expect(sidebar.get()).toEqual({ width: SIDEBAR_DEFAULT, collapsed: false });
  sidebar.drag(300);
  sidebar.toggle();

  expect(createSidebar({ storage }).get()).toEqual({ width: 300, collapsed: true });
});

it("remembers each page's title for the next visit", () => {
  const titles = createPageTitles({ storage });
  titles.remember("/path/", "Подъём");

  expect(createPageTitles({ storage }).of("/path/")).toBe("Подъём");
  expect(titles.of("/settings/")).toBe("");
});
