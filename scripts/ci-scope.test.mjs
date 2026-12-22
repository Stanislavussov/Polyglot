import { describe, expect, it } from "vitest";
import { readWorkspace } from "./check-docker-layers.mjs";
import { decide, FULL, IMAGES, scopeFor, toOutputs, VERIFIED } from "./ci-scope.mjs";

const packages = readWorkspace();
const scope = (...files) => scopeFor(files, packages);
const ALL_IMAGES = IMAGES.map((image) => image.name);

describe("scopeFor", () => {
  it("runs nothing but the repository's own script tests for a docs change", () => {
    expect(scope("README.md", "@docs/agents/deployment.md")).toEqual({
      verified: false,
      tests: ["scripts/"],
      integration: false,
      images: [],
    });
  });

  it("tests one app alone when nothing depends on it", () => {
    expect(scope("apps/admin/src/pages/index.astro")).toEqual({
      verified: false,
      tests: ["apps/admin/", "scripts/"],
      integration: false,
      images: [],
    });
  });

  it("follows dependents transitively: core reaches the adapters, both apps and the database lane", () => {
    const result = scope("packages/core/src/index.ts");
    expect(result.tests).toEqual(expect.arrayContaining(["packages/adapters/db/", "apps/bot/", "apps/web-api/"]));
    expect(result.tests).not.toContain("apps/admin/");
    expect(result.integration).toBe(true);
  });

  it("knows the links package.json does not show", () => {
    // web copies core's locale files, and web-api's integration tests import the bot.
    expect(scope("packages/core/src/modules/i18n/locales/en.json").tests).toContain("apps/web/");
    expect(scope("apps/bot/src/metrics.ts").integration).toBe(true);
    // Three packages include the shared type declarations by path.
    expect(scope("packages/@types/temporal.d.ts").tests).toEqual(
      expect.arrayContaining(["apps/bot/", "packages/adapters/db/", "packages/adapters/notifications/"]),
    );
  });

  it("does not run the database lane for a web change", () => {
    expect(scope("apps/web/src/pages/index.astro")).toEqual({
      verified: false,
      tests: ["apps/web/", "scripts/"],
      integration: false,
      images: [],
    });
  });

  it("runs only the bot's unit tests for a release note, because one of them reads the notes", () => {
    expect(scope("@docs/releases/unreleased/en.md")).toEqual({
      verified: false,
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
    "packages/core/src/index.ts",
    "packages/adapters/db/drizzle/0001_x.sql",
    "apps/landing/public/logo.svg",
    "apps/admin/reports-data/manifest.json",
  ])("builds no image for %s, which the checks already cover", (file) => {
    expect(scope(file).images).toEqual([]);
  });

  it("builds the images a changed build setup reaches", () => {
    expect(scope("apps/admin/astro.config.mjs").images).toEqual(["admin"]);
    expect(scope("apps/web/scripts/build-i18n.ts").images).toEqual(["web-api"]);
    expect(scope("packages/core/tsconfig.json").images).toEqual(["bot", "migrate", "admin-api", "web-api"]);
    // Source next to it adds no image of its own.
    expect(scope("apps/admin/astro.config.mjs", "apps/bot/src/metrics.ts").images).toEqual(["admin"]);
  });

  it.each([
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    ".dockerignore",
    "deploy/nginx-landing.conf",
    "tsconfig.json",
    "apps/bot/package.json",
    ".github/workflows/ci.yml",
    "scripts/ci-scope.mjs",
    "test/integration/setup.ts",
    "packages/core/src/test-setup.ts",
    "packages/brand-new/src/index.ts",
    "some-unknown-file",
  ])("runs everything for %s", (file) => {
    expect(scope("README.md", file)).toEqual(FULL);
  });

  it("runs everything when the change list is empty", () => {
    expect(scope()).toEqual(FULL);
  });

  it("leaves the tests unfiltered and builds every image in a full run", () => {
    expect(FULL).toEqual({ verified: false, tests: [], integration: true, images: ALL_IMAGES });
  });
});

const REPO = "owner/repo";
const TREE = "a".repeat(40);
const passedRun = {
  event: "pull_request",
  path: ".github/workflows/ci.yml",
  conclusion: "success",
  head_repository: { full_name: REPO },
};
const artifactFor = (tree, over = {}) => ({
  name: `tested-${tree}`,
  expired: false,
  workflow_run: { id: 7 },
  ...over,
});

/** A repository with one recorded artifact and the run that uploaded it. */
const github =
  ({ artifact = artifactFor(TREE), run = {}, greenBase = false } = {}) =>
  (path) => {
    if (path.includes("/actions/artifacts?")) {
      const name = new URLSearchParams(path.split("?")[1]).get("name");
      return { artifacts: artifact.name === name ? [artifact] : [] };
    }
    if (path === `repos/${REPO}/actions/runs/7`) return { ...passedRun, ...run };
    // Any other question is "did this commit pass?", which a master push must never ask.
    return { total_count: greenBase ? 1 : 0 };
  };

const decideWith = (over) =>
  decide({
    event: "push",
    ref: "refs/heads/master",
    repository: REPO,
    packages,
    git: (...args) => (args.includes("diff") ? "" : TREE),
    api: github(),
    ...over,
  });

describe("decide on a master push", () => {
  it("skips a tree that passed in a pull request, however it was merged", () => {
    expect(decideWith()).toEqual(VERIFIED);
  });

  it("runs everything when the lockfile changed, so that master stores the new pnpm cache", () => {
    const git = (...args) => (args.includes("diff") ? "pnpm-lock.yaml" : TREE);
    expect(decideWith({ git })).toEqual(FULL);
  });

  it("runs everything after a revert, although the merged head itself is green", () => {
    // master reverted something the pull request branch still has: the run tested
    // merge(base, head), so its record names another tree than the head's own.
    const api = github({ artifact: artifactFor("b".repeat(40)), greenBase: true });
    expect(decideWith({ api })).toEqual(FULL);
  });

  it("is not fooled by a develop pull request with the same head", () => {
    const api = github({ artifact: artifactFor("c".repeat(40)), greenBase: true });
    expect(decideWith({ api })).toEqual(FULL);
  });

  it.each([
    ["the artifact expired", { artifact: artifactFor(TREE, { expired: true }) }],
    ["the run failed", { run: { conclusion: "failure" } }],
    ["the run is not finished", { run: { conclusion: null } }],
    ["the run was not a pull request", { run: { event: "workflow_dispatch" } }],
    ["another workflow made the artifact", { run: { path: ".github/workflows/other.yml" } }],
    ["the run came from a fork", { run: { head_repository: { full_name: "fork/repo" } } }],
    ["the source repository is gone", { run: { head_repository: null } }],
  ])("runs everything when %s", (_reason, state) => {
    expect(decideWith({ api: github(state) })).toEqual(FULL);
  });

  it("ignores an artifact with another name, whatever the API filter returned", () => {
    const api = (path) =>
      path.includes("/artifacts?") ? { artifacts: [artifactFor("b".repeat(40))] } : { ...passedRun };
    expect(decideWith({ api })).toEqual(FULL);
  });

  it("runs everything on an API error or an unexpected answer", () => {
    const failing = () => {
      throw new Error("HTTP 502");
    };
    expect(decideWith({ api: failing })).toEqual(FULL);
    expect(decideWith({ api: () => ({}) })).toEqual(FULL);
  });
});

describe("decide on other events", () => {
  const git = (...args) => (args.includes("diff") ? "apps/admin/src/pages/index.astro\n" : "base");
  const onPullRequest = (api) => decideWith({ event: "pull_request", ref: "refs/pull/1/merge", git, api });

  it("scopes a pull request on top of a green base only", () => {
    expect(onPullRequest(github({ greenBase: true })).tests).toEqual(["apps/admin/", "scripts/"]);
    expect(onPullRequest(github())).toEqual(FULL);
  });

  it("runs everything on a develop push and on a manual run", () => {
    expect(decideWith({ ref: "refs/heads/develop" })).toEqual(FULL);
    expect(decideWith({ event: "workflow_dispatch" })).toEqual(FULL);
  });
});

describe("toOutputs", () => {
  const lines = (value) => toOutputs(value, packages).split("\n");

  it("prints every output, with false only where a job may be skipped", () => {
    expect(lines(FULL)).toEqual(["check=true", "tests=", "integration=true", "docker=true", "skip_images=,,"]);
    expect(lines(VERIFIED).slice(0, 4)).toEqual(["check=false", "tests=", "integration=false", "docker=false"]);
  });

  it("names the images to skip, so that a lost value builds them all", () => {
    expect(lines(scope("deploy/Dockerfile.admin"))).toContain("skip_images=,bot,migrate,admin-api,web-api,landing,");
  });

  it.each([
    ["a missing field", { integration: undefined }],
    ["a string instead of a boolean", { integration: "false" }],
    ["an unknown image", { images: ["bto"] }],
    ["an unknown test directory", { tests: ["apps/none/"] }],
    ["a verified run that still has work", { verified: true }],
  ])("throws on %s", (_reason, over) => {
    expect(() => lines({ ...FULL, ...over })).toThrow("Malformed scope");
  });
});
