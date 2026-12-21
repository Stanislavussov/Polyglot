import { describe, expect, it } from "vitest";
import { readWorkspace } from "./check-docker-layers.mjs";
import { fullScope, IMAGES, isTestedMerge, scopeFor } from "./ci-scope.mjs";

const packages = readWorkspace();
const scope = (...files) => scopeFor(files, packages);
const ALL_IMAGES = IMAGES.map((image) => image.name);

describe("scopeFor", () => {
  it("runs nothing but the repository's own script tests for a docs change", () => {
    expect(scope("README.md", "@docs/agents/deployment.md")).toEqual({
      tests: ["scripts/"],
      integration: false,
      images: [],
    });
  });

  it("tests one app alone when nothing depends on it", () => {
    expect(scope("apps/admin/src/pages/index.astro")).toEqual({
      tests: ["apps/admin/", "scripts/"],
      integration: false,
      images: ["admin"],
    });
  });

  it("follows dependents transitively: core reaches the adapters, both apps and the database lane", () => {
    const result = scope("packages/core/src/index.ts");
    expect(result.tests).toEqual(expect.arrayContaining(["packages/adapters/db/", "apps/bot/", "apps/web-api/"]));
    expect(result.tests).not.toContain("apps/admin/");
    expect(result.integration).toBe(true);
    expect(result.images).toEqual(["bot", "migrate", "admin-api", "web-api"]);
  });

  it("knows the links package.json does not show", () => {
    // web copies core's locale files, and web-api's integration tests import the bot.
    expect(scope("packages/core/src/modules/i18n/locales/en.json").tests).toContain("apps/web/");
    expect(scope("apps/bot/src/metrics.ts").integration).toBe(true);
  });

  it("rebuilds the image that carries the web build, without the database lane", () => {
    expect(scope("apps/web/src/pages/index.astro")).toEqual({
      tests: ["apps/web/", "scripts/"],
      integration: false,
      images: ["web-api"],
    });
  });

  it("runs only the bot's unit tests for a release note, because one of them reads the notes", () => {
    expect(scope("@docs/releases/unreleased/en.md")).toEqual({
      tests: ["apps/bot/", "scripts/"],
      integration: false,
      images: [],
    });
  });

  it("builds only the image whose Dockerfile changed", () => {
    expect(scope("deploy/Dockerfile.landing").images).toEqual(["landing"]);
    expect(scope("deploy/Dockerfile").images).toEqual(["bot", "migrate"]);
  });

  it.each([
    "pnpm-lock.yaml",
    "tsconfig.json",
    "apps/bot/package.json",
    ".github/workflows/ci.yml",
    "scripts/ci-scope.mjs",
    "test/integration/setup.ts",
    "packages/brand-new/src/index.ts",
    "some-unknown-file",
  ])("runs everything for %s", (file) => {
    expect(scope("README.md", file)).toEqual(fullScope(packages));
  });

  it("runs everything when the change list is empty", () => {
    expect(scope()).toEqual(fullScope(packages));
  });

  it("covers every image and package in a full run", () => {
    const full = fullScope(packages);
    expect(full.images).toEqual(ALL_IMAGES);
    expect(full.tests).toHaveLength(packages.length + 1);
  });
});

describe("isTestedMerge", () => {
  const merge = { tree: "t1", parents: [{ tree: "t0" }, { sha: "head", tree: "t1" }] };

  it("accepts a merge that adds nothing to a pull request head that passed", () => {
    expect(isTestedMerge(merge, (sha) => sha === "head")).toBe(true);
  });

  it("rejects a head that never passed", () => {
    expect(isTestedMerge(merge, () => false)).toBe(false);
  });

  it("rejects a merge that differs from what the pull request tested", () => {
    expect(isTestedMerge({ ...merge, tree: "t2" }, () => true)).toBe(false);
  });

  it("rejects a direct push", () => {
    expect(isTestedMerge({ tree: "t1", parents: [{ sha: "a", tree: "t1" }] }, () => true)).toBe(false);
  });
});
