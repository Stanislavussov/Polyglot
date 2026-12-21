// Decides how much of CI a run needs. Private repositories pay per started minute,
// so a run tests the changed packages and everything that depends on them, and a
// merge whose exact code already passed in its pull request is not tested twice.
// Every doubt (unknown file, unreadable history, base not proven green) means a full run.
//
// Run by .github/workflows/ci.yml; writes `verified`, `tests`, `integration`, `images`
// to $GITHUB_OUTPUT.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readWorkspace } from "./check-docker-layers.mjs";

export const IMAGES = [
  { name: "bot", dir: "apps/bot", dockerfile: "deploy/Dockerfile" },
  { name: "migrate", dir: "apps/bot", dockerfile: "deploy/Dockerfile" },
  { name: "admin-api", dir: "apps/admin-api", dockerfile: "deploy/Dockerfile.admin-api" },
  { name: "web-api", dir: "apps/web-api", alsoCarries: "apps/web", dockerfile: "deploy/Dockerfile.web-api" },
  { name: "admin", dir: "apps/admin", dockerfile: "deploy/Dockerfile.admin" },
  { name: "landing", dir: "apps/landing", dockerfile: "deploy/Dockerfile.landing" },
];

/** Links package.json does not show: dir -> dirs it reads by path. */
const HIDDEN_LINKS = {
  // build-i18n copies the locale files.
  "apps/web": ["packages/core"],
  // The integration tests import the bot's helpers.
  "apps/web-api": ["apps/bot"],
};

const INTEGRATION_DIRS = ["apps/admin-api", "apps/bot", "apps/web-api", "packages/adapters/db"];
const SCRIPT_TESTS = "scripts/";

const isInert = (file) =>
  /^[^/]+\.md$/.test(file) || file.startsWith(".claude/") || (file.startsWith("@docs/") && !isReleaseNote(file));
const isReleaseNote = (file) => file.startsWith("@docs/releases/");

export function fullScope(packages) {
  return {
    tests: [...packages.map((pkg) => `${pkg.dir}/`), SCRIPT_TESTS].sort(),
    integration: true,
    images: IMAGES.map((image) => image.name),
  };
}

export function scopeFor(files, packages) {
  if (files.length === 0) return fullScope(packages);

  const affected = new Set();
  const images = new Set();
  // Nearly every change carries a note, and only one bot unit test reads them:
  // counting the bot as changed would switch the whole database lane back on.
  const notesTests = files.some(isReleaseNote) ? ["apps/bot/"] : [];
  for (const file of files) {
    if (isInert(file) || isReleaseNote(file)) continue;
    const ownImages = IMAGES.filter((image) => image.dockerfile === file);
    if (ownImages.length > 0) {
      for (const image of ownImages) images.add(image.name);
      continue;
    }
    const pkg = packages.find(({ dir }) => file.startsWith(`${dir}/`));
    // Every image installs from every package.json, so a manifest touches all of them.
    if (!pkg || file.endsWith("/package.json")) return fullScope(packages);
    affected.add(pkg.dir);
  }

  const dirByName = new Map(packages.map(({ name, dir }) => [name, dir]));
  const linksOf = ({ dir, deps, devDeps = [] }) => [
    ...[...deps, ...devDeps].map((name) => dirByName.get(name)),
    ...(HIDDEN_LINKS[dir] ?? []),
  ];
  let size;
  do {
    size = affected.size;
    for (const pkg of packages) {
      if (linksOf(pkg).some((dir) => affected.has(dir))) affected.add(pkg.dir);
    }
  } while (affected.size > size);

  for (const image of IMAGES) {
    if (affected.has(image.dir) || affected.has(image.alsoCarries)) images.add(image.name);
  }
  return {
    tests: [...new Set([...[...affected].map((dir) => `${dir}/`), ...notesTests, SCRIPT_TESTS])].sort(),
    integration: INTEGRATION_DIRS.some((dir) => affected.has(dir)),
    images: IMAGES.map((image) => image.name).filter((name) => images.has(name)),
  };
}

/** A merge is already tested when it equals its pull request head and that head passed. */
export function isTestedMerge({ tree, parents }, passed) {
  const head = parents[1];
  return parents.length === 2 && head.tree === tree && passed(head.sha);
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

function readCommit(ref) {
  const [tree, parents] = git("show", "-s", "--format=%T|%P", ref).split("|");
  return {
    tree,
    parents: parents
      .split(" ")
      .filter(Boolean)
      .map((sha) => ({ sha, tree: git("show", "-s", "--format=%T", sha) })),
  };
}

function hasGreenRun(sha, workflow, event) {
  const query = `repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/${workflow}/runs?head_sha=${sha}&event=${event}&status=success&per_page=1`;
  return Number(execFileSync("gh", ["api", query, "--jq", ".total_count"], { encoding: "utf8" })) > 0;
}

function decide(packages) {
  const full = { verified: false, ...fullScope(packages) };
  const { GITHUB_EVENT_NAME: event, GITHUB_REF: ref } = process.env;
  try {
    if (event === "push" && ref === "refs/heads/master") {
      const tested = isTestedMerge(readCommit("HEAD"), (sha) => hasGreenRun(sha, "ci.yml", "pull_request"));
      return tested ? { verified: true, tests: [], integration: false, images: [] } : full;
    }
    if (event === "pull_request") {
      // HEAD is GitHub's test merge, so its first parent is the base it would land on.
      // A red base would hide its own failure in packages this change does not touch,
      // and the merge would then deploy it: scope only on top of a green one.
      const base = git("rev-parse", "HEAD^1");
      if (!hasGreenRun(base, "deploy.yml", "push") && !hasGreenRun(base, "ci.yml", "push")) return full;
      const files = git("-c", "core.quotePath=false", "diff", "--no-renames", "--name-only", base, "HEAD");
      return { verified: false, ...scopeFor(files.split("\n").filter(Boolean), packages) };
    }
  } catch (error) {
    console.log(`Cannot read history, running everything: ${error.message}`);
  }
  return full;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { verified, tests, integration, images } = decide(readWorkspace());
  const output = [
    `verified=${verified}`,
    `tests=${tests.join(" ")}`,
    `integration=${integration}`,
    // Commas on both ends let the workflow match a whole name: "admin" is not "admin-api".
    `images=${images.length > 0 ? `,${images.join(",")},` : ""}`,
  ].join("\n");
  console.log(output);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${output}\n`);
}
