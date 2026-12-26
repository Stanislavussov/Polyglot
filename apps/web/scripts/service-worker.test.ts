import { describe, expect, it } from "vitest";
import { injectBuild, precacheEntries, shellVersion } from "./service-worker";

describe("precacheEntries", () => {
  it("caches every page under the URL a link uses, with its trailing slash", () => {
    expect(precacheEntries(["index.html", "translate/index.html", "learn/mentor/index.html"])).toEqual([
      "/",
      "/learn/mentor/",
      "/translate/",
    ]);
  });

  it("caches the scripts and styles every page needs", () => {
    expect(precacheEntries(["_astro/AppShell.abc.js", "_astro/BaseLayout.def.css"])).toEqual([
      "/_astro/AppShell.abc.js",
      "/_astro/BaseLayout.def.css",
    ]);
  });

  it("leaves the 250 flag pictures to be cached when first shown", () => {
    expect(precacheEntries(["_astro/rs.CnTO3ehk.svg"])).toEqual([]);
  });

  it("leaves the phrase run's 3D engine to be cached when the game is first opened", () => {
    expect(precacheEntries(["_astro/engine.CnTO3ehk.js"])).toEqual([]);
  });

  it("leaves the emoji picker's search words to be cached when it is first opened", () => {
    expect(precacheEntries(["_astro/emoji-words.ru.CnTO3ehk.js"])).toEqual([]);
  });

  it("leaves what the memes mean to be cached when the game is first opened", () => {
    expect(precacheEntries(["_astro/meme-meanings.ru.CnTO3ehk.js"])).toEqual([]);
  });

  it("caches the app's icons and manifest, never the worker itself", () => {
    expect(precacheEntries(["sw.js", "manifest.webmanifest", "favicon.svg", "icon-192.png"])).toEqual([
      "/favicon.svg",
      "/icon-192.png",
      "/manifest.webmanifest",
    ]);
  });
});

describe("shellVersion", () => {
  it("changes when any cached file changes, so a deploy replaces the old shell", () => {
    const before = shellVersion([{ url: "/translate/", body: "<p>old</p>" }]);
    const after = shellVersion([{ url: "/translate/", body: "<p>new</p>" }]);
    expect(before).not.toBe(after);
  });

  it("stays the same for the same build", () => {
    const files = [{ url: "/", body: "a" }];
    expect(shellVersion(files)).toBe(shellVersion(files));
  });
});

describe("injectBuild", () => {
  it("writes the version and file list into the worker", () => {
    const source = "const BUILD = null;\nconsole.log(BUILD);";
    expect(injectBuild(source, { version: "v1", precache: ["/"] })).toBe(
      'const BUILD = {"version":"v1","precache":["/"]};\nconsole.log(BUILD);',
    );
  });

  it("fails the build when the worker lost its placeholder, instead of shipping one that never caches", () => {
    expect(() => injectBuild("const BUILD = {};", { version: "v1", precache: [] })).toThrow(/placeholder/);
  });
});
