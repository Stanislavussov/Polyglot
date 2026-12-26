/**
 * Spec — the panel's map.
 * 1. Every page is in the menu, once; nothing in the menu leads nowhere.
 * 2. The page that is open is found by its address, and by nothing that only begins the same.
 */
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OVERVIEW, placeOf, SECTIONS } from "./navigation";

const pages = [OVERVIEW, ...SECTIONS.flatMap((section) => section.pages)];

describe("the panel's map", () => {
  it("has every page of the panel once", () => {
    const files = readdirSync(new URL("../pages", import.meta.url))
      .filter((file) => file.endsWith(".astro") && file !== "login.astro")
      .map((file) => (file === "index.astro" ? "/" : `/${file.replace(".astro", "")}`));
    expect(pages.map(({ href }) => href).sort()).toEqual(files.sort());
    expect(new Set(pages.map(({ name }) => name)).size).toBe(pages.length);
  });

  it.each([
    ["/", "Overview", undefined],
    ["/features", "Feature use", "Statistics"],
    ["/feature-list", "All features", "Features and plans"],
    ["/feature-list/", "All features", "Features and plans"],
  ])("finds %s", (path, page, section) => {
    expect(placeOf(path)?.page.name).toBe(page);
    expect(placeOf(path)?.section?.name).toBe(section);
  });

  it("does not take an unknown address for a page", () => {
    expect(placeOf("/features-old")).toBeNull();
  });
});
