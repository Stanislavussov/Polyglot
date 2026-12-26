import type { LegalDocumentsPort } from "@polyglot/core";

const SITE = "https://polyglot.monster";
const PATHS = { en: "/terms/", cs: "/cs/terms/" } as const;
const FILENAMES = { en: "polyglot-monster-terms.txt", cs: "polyglot-monster-podminky.txt" } as const;
const TIMEOUT_MS = 15_000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** The article of a page of our own site as plain text. Not for anybody else's HTML. */
export function articleText(html: string): string {
  const article = /<article[^>]*>([\s\S]*)<\/article>/.exec(html)?.[1];
  if (!article) throw new Error("the page has no article");
  return article
    .replace(/<nav[\s\S]*?<\/nav>/g, "")
    .replace(/\s+/g, " ")
    .replace(/<a [^>]*href="(\/[^"]*|https?:[^"]*)"[^>]*>(.*?)<\/a>/g, (_all, href: string, text: string) => {
      return `${text} (${href.startsWith("/") ? SITE + href : href})`;
    })
    .replace(/<li[^>]*>/g, "\n- ")
    .replace(/<h[1-6][^>]*>/g, "\n\n\n")
    .replace(/<(p|ul|ol|div)[ >]/g, "\n\n$&")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec?: string, hex?: string, name?: string) => {
      if (name) return ENTITIES[name] ?? all;
      return String.fromCodePoint(dec ? Number(dec) : Number.parseInt(hex ?? "", 16));
    })
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}- /g, "\n\n- ")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

/** Reads the terms from the website, so that a letter never carries a text other than the published one. */
export function createPublishedTerms(http: typeof fetch = fetch, site = SITE): LegalDocumentsPort {
  return {
    async terms(lang) {
      const response = await http(`${site}${PATHS[lang]}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`terms page answered ${response.status}`);
      return {
        filename: FILENAMES[lang],
        mime: "text/plain; charset=utf-8",
        bytes: new TextEncoder().encode(articleText(await response.text())),
      };
    },
  };
}
