// Decides how much of CI a run needs. Private repositories pay per started minute,
// so a run tests the changed packages and everything that depends on them, and a
// merge whose exact code already passed in its pull request is not tested twice.
// Every doubt (unknown file, unreadable history, base not proven green) means a full run,
// and ci.yml reads the outputs the same way: only an explicit "false" skips a job.
//
// Run by the `scope` job of .github/workflows/ci.yml, before any install: Node built-ins only.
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
  // Their tsconfig includes the Temporal declarations by path.
  "apps/bot": ["packages/@types"],
  "packages/adapters/db": ["packages/@types"],
  "packages/adapters/notifications": ["packages/@types"],
  // build-i18n copies the locale files.
  "apps/web": ["packages/core"],
  // The integration tests import the bot's helpers.
  "apps/web-api": ["apps/bot"],
};

const INTEGRATION_DIRS = ["apps/admin-api", "apps/bot", "apps/web-api", "packages/adapters/db"];
const SCRIPT_TESTS = "scripts/";
// The setup file of every unit test, although it lives inside one package.
const TEST_SETUP = "packages/core/src/test-setup.ts";

const isInert = (file) =>
  /^[^/]+\.md$/.test(file) || file.startsWith(".claude/") || (file.startsWith("@docs/") && !isReleaseNote(file));
// `check` compiles these, and the release builds every image before it touches the server.
// Anything else in a package (tsconfig, astro config, build scripts) can make the image
// build differ from the one in `check`, so it gets a real image build.
const isPlainSource = (file, { dir }) => /^(src|public|drizzle|reports-data)\//.test(file.slice(dir.length + 1));
const isReleaseNote = (file) => file.startsWith("@docs/releases/");

const IMAGE_NAMES = IMAGES.map((image) => image.name);
// No test directories means no filter: `pnpm test` then runs every test.
export const FULL = { verified: false, tests: [], integration: true, images: IMAGE_NAMES };
export const VERIFIED = { verified: true, tests: [], integration: false, images: [] };

export function scopeFor(files, packages) {
  if (files.length === 0 || files.includes(TEST_SETUP)) return FULL;

  const changed = new Set();
  const buildSetupChanged = new Set();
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
    if (!pkg || file.endsWith("/package.json")) return FULL;
    changed.add(pkg.dir);
    if (!isPlainSource(file, pkg)) buildSetupChanged.add(pkg.dir);
  }

  const affected = withDependents(changed, packages);
  const rebuilt = withDependents(buildSetupChanged, packages);
  for (const image of IMAGES) {
    if (rebuilt.has(image.dir) || rebuilt.has(image.alsoCarries)) images.add(image.name);
  }
  return {
    verified: false,
    tests: [...new Set([...[...affected].map((dir) => `${dir}/`), ...notesTests, SCRIPT_TESTS])].sort(),
    integration: INTEGRATION_DIRS.some((dir) => affected.has(dir)),
    images: IMAGE_NAMES.filter((name) => images.has(name)),
  };
}

function withDependents(dirs, packages) {
  const affected = new Set(dirs);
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
  return affected;
}

/**
 * Whether a pull request run passed on exactly this tree. The run's head commit proves
 * nothing: the run tested the merge of base and head, which differs from the head once the
 * base moved or reverted something. So each run records its tree as an artifact name.
 */
export function isTestedTree(tree, repository, api) {
  const name = `tested-${tree}`;
  const { artifacts } = api(`repos/${repository}/actions/artifacts?name=${name}&per_page=100`);
  return artifacts.some((artifact) => {
    if (artifact.name !== name || artifact.expired !== false) return false;
    const run = api(`repos/${repository}/actions/runs/${artifact.workflow_run.id}`);
    return (
      run.event === "pull_request" &&
      run.path === ".github/workflows/ci.yml" &&
      run.conclusion === "success" &&
      // A fork controls its own copy of the workflow, so its artifact is only a claim.
      run.head_repository?.full_name === repository
    );
  });
}

export function decide({ event, ref, repository, packages, git, api }) {
  const isGreen = (sha, workflow) =>
    api(
      `repos/${repository}/actions/workflows/${workflow}/runs?head_sha=${sha}&event=push&status=success&per_page=1`,
    ).total_count > 0;
  try {
    if (event === "push" && ref === "refs/heads/master") {
      // Pull requests can restore only master's pnpm cache, and only a run of `check` writes it.
      if (git("diff", "--name-only", "HEAD^1", "HEAD", "--", "pnpm-lock.yaml")) return FULL;
      return isTestedTree(git("rev-parse", "HEAD^{tree}"), repository, api) ? VERIFIED : FULL;
    }
    if (event === "pull_request") {
      // HEAD is GitHub's test merge, so its first parent is the base it would land on.
      // A red base would hide its own failure in packages this change does not touch,
      // and the merge would then deploy it: scope only on top of a green one.
      const base = git("rev-parse", "HEAD^1");
      if (!isGreen(base, "deploy.yml") && !isGreen(base, "ci.yml")) return FULL;
      const files = git("-c", "core.quotePath=false", "diff", "--no-renames", "--name-only", base, "HEAD");
      return scopeFor(files.split("\n").filter(Boolean), packages);
    }
  } catch (error) {
    console.log(`Cannot prove a smaller scope, running everything: ${error.message}`);
  }
  return FULL;
}

/** The job outputs; throws on a malformed scope, so that the scope job fails instead of guessing. */
export function toOutputs({ verified, tests, integration, images }, packages) {
  const testDirs = [...packages.map(({ dir }) => `${dir}/`), SCRIPT_TESTS];
  const valid =
    typeof verified === "boolean" &&
    typeof integration === "boolean" &&
    Array.isArray(tests) &&
    tests.every((dir) => testDirs.includes(dir)) &&
    Array.isArray(images) &&
    images.every((name) => IMAGE_NAMES.includes(name)) &&
    !(verified && (integration || images.length > 0));
  if (!valid) throw new Error(`Malformed scope: ${JSON.stringify({ verified, tests, integration, images })}`);

  const skipped = IMAGE_NAMES.filter((name) => !images.includes(name));
  return [
    `check=${!verified}`,
    `tests=${tests.join(" ")}`,
    `integration=${integration}`,
    `docker=${images.length > 0}`,
    // Lists what to skip, so that a lost value builds every image. Commas on both ends
    // let the workflow match a whole name: "admin" is not "admin-api".
    `skip_images=,${skipped.join(",")},`,
  ].join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = (command, args) => execFileSync(command, args, { encoding: "utf8" }).trim();
  const packages = readWorkspace();
  const scope = decide({
    event: process.env.GITHUB_EVENT_NAME,
    ref: process.env.GITHUB_REF,
    repository: process.env.GITHUB_REPOSITORY,
    packages,
    git: (...args) => run("git", args),
    api: (path) => JSON.parse(run("gh", ["api", path])),
  });
  const outputs = toOutputs(scope, packages);
  console.log(outputs);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${outputs}\n`);
}
