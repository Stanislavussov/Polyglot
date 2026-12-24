#!/usr/bin/env node
/**
 * CI gate for @docs/releases (see its README): every required language carries
 * the same notes as the English spine. A note itself is optional.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const RELEASES_DIR = join("@docs", "releases");
export const UNRELEASED_DIR = join(RELEASES_DIR, "unreleased");

export function parseBullets(markdown) {
  return markdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim())
    .filter((line) => line.length > 0);
}

/** @returns {string[]} problems, empty when the queue is valid. */
export function validateQueue(required, read) {
  const problems = [];
  const english = parseBullets(read("en.md") ?? "");

  if (english.length === 0) {
    problems.push(`${UNRELEASED_DIR}/en.md has no notes — every release note starts in English.`);
    return problems;
  }

  for (const lang of required) {
    if (lang === "en") continue;
    const content = read(`${lang}.md`);
    if (content === null) {
      problems.push(`${UNRELEASED_DIR}/${lang}.md is missing — ${lang} is a required language.`);
      continue;
    }
    const bullets = parseBullets(content);
    if (bullets.length !== english.length) {
      problems.push(
        `${UNRELEASED_DIR}/${lang}.md has ${bullets.length} note(s), en.md has ${english.length}. ` +
          `Same bullets, same order — a file out of step is dropped and everyone gets English.`,
      );
    }
  }

  return problems;
}

function main() {
  const required = JSON.parse(readFileSync(join(RELEASES_DIR, "languages.json"), "utf8")).required;
  const problems = validateQueue(required, (name) => {
    const path = join(UNRELEASED_DIR, name);
    return existsSync(path) ? readFileSync(path, "utf8") : null;
  });

  if (problems.length > 0) {
    for (const problem of problems) console.error(`::error::${problem}`);
    process.exit(1);
  }

  console.log("Release notes OK.");
}

if (process.argv[1]?.endsWith("check-release-notes.mjs")) main();
