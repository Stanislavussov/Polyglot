import type { EncyclopediaArticle, EncyclopediaPort } from "@polyglot/core";

/** A reader waits for this on top of the AI: a slow encyclopedia is the same as none. */
const TIMEOUT_MS = 3_000;
const MAX_SUMMARY_LENGTH = 350;

interface Page {
  title: string;
  missing?: boolean;
  invalid?: boolean;
  extract?: string;
  canonicalurl?: string;
  pageprops?: { disambiguation?: string };
  langlinks?: { title: string }[];
}

/** One request for everything the card needs: the opening text, the address, the same article in `linkLang`. */
async function readPage(title: string, lang: string, linkLang: string | null): Promise<Page | null> {
  // The code becomes a host name: nothing but a language may get there.
  if (!/^[a-z]{2,3}$/.test(lang)) return null;
  const query = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    redirects: "1",
    prop: linkLang ? "extracts|info|pageprops|langlinks" : "extracts|info|pageprops",
    exintro: "1",
    explaintext: "1",
    inprop: "url",
    ppprop: "disambiguation",
    ...(linkLang ? { lllang: linkLang } : {}),
    // "|" separates titles in this API.
    titles: title.replaceAll("|", " "),
  });
  try {
    const response = await fetch(`https://${lang}.wikipedia.org/w/api.php?${query}`, {
      // Wikimedia refuses clients that do not say who they are.
      headers: { "User-Agent": "PolyglotMonster/1.0 (https://polyglot.monster/)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { query?: { pages?: Page[] } };
    const page = body.query?.pages?.[0];
    // A page listing several meanings answers nothing.
    if (!page || page.missing || page.invalid || page.pageprops?.disambiguation !== undefined) return null;
    return page;
  } catch {
    return null;
  }
}

/** Whole sentences up to the limit; a first sentence longer than that is cut at a word. */
export function shorten(extract: string, lang: string): string | null {
  // The API leaves a hole where a pronunciation stood: "Praha ( ; ...)".
  const text = extract
    .replace(/\s+/g, " ")
    .replace(/\(\s*[;,]\s*/g, "(")
    .replace(/\s*\(\s*\)/g, "")
    .trim();
  if (text.length <= MAX_SUMMARY_LENGTH) return text || null;
  let kept = "";
  for (const { segment } of new Intl.Segmenter(lang, { granularity: "sentence" }).segment(text)) {
    if (kept.length + segment.trimEnd().length > MAX_SUMMARY_LENGTH) break;
    kept += segment;
  }
  if (kept.trim()) return kept.trim();
  return `${text.slice(0, MAX_SUMMARY_LENGTH).replace(/\s+\S*$/, "")}…`;
}

function toArticle(page: Page, lang: string): EncyclopediaArticle {
  return {
    title: page.title,
    summary: shorten(page.extract ?? "", lang),
    url: page.canonicalurl ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
  };
}

export const wikipedia: EncyclopediaPort = {
  async find(title, titleLang, readerLang) {
    const page = await readPage(title, titleLang, titleLang === readerLang ? null : readerLang);
    if (!page) return null;
    if (titleLang === readerLang) return toArticle(page, titleLang);
    const translated = page.langlinks?.[0]?.title;
    const own = translated ? await readPage(translated, readerLang, null) : null;
    return own ? toArticle(own, readerLang) : { ...toArticle(page, titleLang), summary: null };
  },
};
