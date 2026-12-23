import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC_DIR = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(join(SRC_DIR, path), "utf8");

// Browsers each honour a different one of these, so losing any of them brings the zoom back on some phones only.
describe("page zoom on phones", () => {
  it("is off in the viewport tag, which also stops iOS zooming into a focused field", () => {
    const viewport = read("layouts/BaseLayout.astro").match(/<meta name="viewport" content="([^"]+)"/)?.[1];
    expect(viewport).toContain("maximum-scale=1.0");
    expect(viewport).toContain("user-scalable=no");
  });

  it("is off for pinch and double tap under a finger, while scrolling stays", () => {
    expect(read("styles/tailwind.css")).toMatch(/@media \(pointer: coarse\) \{\s*html \{\s*touch-action: pan-x pan-y;/);
  });

  it("covers every page: none writes a viewport tag of its own", () => {
    const pages = readdirSync(join(SRC_DIR, "pages"), { recursive: true, encoding: "utf8" }).filter((name) =>
      name.endsWith(".astro"),
    );
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.filter((name) => read(join("pages", name)).includes('name="viewport"'))).toEqual([]);
  });
});
