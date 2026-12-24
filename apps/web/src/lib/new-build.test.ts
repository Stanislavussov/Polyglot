import { describe, expect, it } from "vitest";
import { bundlesDiffer } from "./new-build";

const page = (...bundles: string[]) =>
  `<html>${bundles.map((name) => `<link href="/_astro/${name}">`).join("")}</html>`;

describe("offering an update", () => {
  it("is due when the saved page runs other bundles", () => {
    expect(bundlesDiffer(page("AppShell.new1.js", "Base.a.css"), page("AppShell.old1.js", "Base.a.css"))).toBe(true);
    expect(bundlesDiffer(page("AppShell.a.js", "Base.new1.css"), page("AppShell.a.js", "Base.old1.css"))).toBe(true);
  });

  it("is not due when the page on screen already runs them, whatever else it has loaded since", () => {
    const saved = page("AppShell.a.js", "Base.a.css");
    expect(bundlesDiffer(saved, page("AppShell.a.js", "Base.a.css", "ReviewView.b.js"))).toBe(false);
  });

  it("is not due when only the text around the bundles changed", () => {
    expect(bundlesDiffer(`${page("AppShell.a.js")}<!-- new -->`, page("AppShell.a.js"))).toBe(false);
  });
});
