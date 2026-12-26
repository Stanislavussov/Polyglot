import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vitest/config";

const ENGLISH = new URL("../../../../packages/core/src/modules/i18n/locales/en.json", import.meta.url);

/**
 * Every text of the site reads as its key and what was put into it, `web.review.stageUp(word=Hund)`: a scenario finds a
 * button by the key, and a reworded text changes no snapshot.
 */
export function textsByKey(): Plugin {
  return {
    name: "texts-by-key",
    enforce: "pre",
    load(id) {
      if (!/\/i18n\/generated\/\w+\.json/.test(id)) return null;
      const texts = JSON.parse(readFileSync(ENGLISH, "utf8")) as Record<string, string>;
      const named = Object.entries(texts).map(([key, text]) => {
        const params = [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name))];
        return [key, params.length ? `${key}(${params.map((name) => `${name}={${name}}`).join(", ")})` : key];
      });
      return JSON.stringify(Object.fromEntries(named));
    },
  };
}

/** The visual audit's answers open files of the repository by their own address, which Vite makes an address of the site. */
export function cannedAnswers(): Plugin {
  return {
    name: "canned-answers",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("/visual-audit/")) return null;
      return code.replaceAll("import.meta.url", JSON.stringify(pathToFileURL(id).href));
    },
  };
}

const DRAWN: readonly [RegExp, string][] = [
  [/\/phrase-run\/engine\.ts$/, "run-engine.ts"],
  [/\/slope\/painter\.ts$/, "slope-painter.ts"],
];

/** The make-believe browser draws no canvas: what paints the games has a stand-in, wherever it is kept. */
export function withoutPainters(): Plugin {
  return {
    name: "without-painters",
    enforce: "pre",
    load(id) {
      const [, standIn] = DRAWN.find(([file]) => file.test(id)) ?? [];
      return standIn ? readFileSync(new URL(`./stand-ins/${standIn}`, import.meta.url), "utf8") : null;
    },
  };
}
