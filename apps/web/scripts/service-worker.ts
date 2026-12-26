import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";

const PLACEHOLDER = "const BUILD = null;";
const STATIC_FILES = new Set([
  "manifest.webmanifest",
  "favicon.svg",
  "favicon.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-192.png",
  "icon-maskable-512.png",
]);

interface Build {
  version: string;
  precache: string[];
}

/**
 * Kept by the worker once first used, not on install: the phrase run with three.js in it (half a megabyte for one
 * game), the emoji picker's search words (1.8 MB for eleven languages, of which a learner needs two) and what the memes mean.
 */
const ON_USE = /^_astro\/(engine|emoji-words|meme-meanings)\./;

/** URLs the worker saves on install, from paths relative to the build output. */
export function precacheEntries(files: string[]): string[] {
  const urls = files.flatMap((file) => {
    if (file === "index.html") return ["/"];
    if (file.endsWith("/index.html")) return [`/${file.slice(0, -"index.html".length)}`];
    // Flag SVGs are most of the output's weight; a learner sees only a handful of them.
    if (ON_USE.test(file)) return [];
    if (file.startsWith("_astro/") && /\.(js|css)$/.test(file)) return [`/${file}`];
    return STATIC_FILES.has(file) ? [`/${file}`] : [];
  });
  return urls.sort();
}

export function shellVersion(files: { url: string; body: string | Buffer }[]): string {
  const hash = createHash("sha256");
  for (const file of [...files].sort((a, b) => a.url.localeCompare(b.url))) hash.update(file.url).update(file.body);
  return hash.digest("hex").slice(0, 12);
}

export function injectBuild(source: string, build: Build): string {
  if (source.split(PLACEHOLDER).length !== 2)
    throw new Error(`sw.js must contain "${PLACEHOLDER}" exactly once (the placeholder)`);
  return source.replace(PLACEHOLDER, `const BUILD = ${JSON.stringify(build)};`);
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"));
}

function fileFor(url: string): string {
  return url.endsWith("/") ? `${url.slice(1)}index.html` : url.slice(1);
}

/** Gives the built sw.js its precache list; a new list means a new worker, which the page then offers to apply. */
export function serviceWorker(): AstroIntegration {
  return {
    name: "polyglot-service-worker",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const precache = precacheEntries(listFiles(root));
        const version = shellVersion(precache.map((url) => ({ url, body: readFileSync(join(root, fileFor(url))) })));
        const worker = join(root, "sw.js");
        writeFileSync(worker, injectBuild(readFileSync(worker, "utf8"), { version, precache }));
        logger.info(`service worker ${version}: ${precache.length} files precached`);
      },
    },
  };
}
