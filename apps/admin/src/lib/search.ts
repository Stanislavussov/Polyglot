import type { FeatureListItem, FeatureListResponse } from "./api";
import { OVERVIEW, type PanelPage, SECTIONS } from "./navigation";
import { SETTINGS_TABS, settingsHref } from "./settings-catalog";

export interface SearchEntry {
  id: string;
  name: string;
  about: string;
  /** The section it stands in. */
  where: string;
  href: string;
  keywords: string;
  modes: readonly string[];
  /** The plan a feature starts with, or that it is off. */
  badge: string | null;
}

export interface SearchResult extends SearchEntry {
  /** The mode it was found by, when neither the name nor the description says why it is here. */
  by: string | null;
}

export interface SearchGroup {
  name: string;
  entries: SearchResult[];
}

const plain = (text: string): string => text.toLowerCase().replaceAll("ё", "е");
const wordsOf = (text: string): string[] =>
  plain(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** "озвучку" and "озвучки" are one word to whoever searches: a long Russian word is compared without its ending. */
const stem = (word: string): string =>
  /^[а-я]{5,}$/.test(word) ? word.replace(/(?:ами|ями|ов|ев|ей|ой|ый|ий|ая|ое|ые|ие|[аеиоуыэюяьй])$/, "") : word;

const NAME = 8;
const KEYWORD = 5;
const ABOUT = 2;
const MODE = 1;

function weight(entry: SearchEntry, word: string): number {
  const begins = (text: string) => wordsOf(text).some((candidate) => candidate.startsWith(word));
  if (begins(entry.name)) return NAME;
  if (begins(entry.keywords)) return KEYWORD;
  if (begins(entry.about)) return ABOUT;
  return entry.modes.some(begins) || begins(entry.where) ? MODE : 0;
}

function score(entry: SearchEntry, query: string, words: readonly string[]): number {
  const weights = words.map((word) => weight(entry, word));
  if (weights.includes(0)) return 0;
  const whole = plain(entry.name).startsWith(plain(query.trim())) ? NAME : 0;
  return weights.reduce((sum, value) => sum + value, whole);
}

function scored(entries: readonly SearchEntry[], query: string): { entry: SearchResult; score: number }[] {
  const words = wordsOf(query).map(stem);
  if (words.length === 0) return [];
  return entries
    .map((entry) => {
      const plainlyThere = words.every((word) => weight(entry, word) > MODE);
      const mode = entry.modes.find((name) => words.some((word) => wordsOf(name).some((one) => one.startsWith(word))));
      return { entry: { ...entry, by: plainlyThere ? null : (mode ?? null) }, score: score(entry, query, words) };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Everything that has all the typed words, the best first. */
export const found = (entries: readonly SearchEntry[], query: string): SearchResult[] =>
  scored(entries, query).map(({ entry }) => entry);

export const featureAnchor = (name: string): string => wordsOf(name).join("-");

const featureEntry = (item: FeatureListItem, where: string): SearchEntry => ({
  id: `feature-${featureAnchor(item.name)}`,
  name: item.name,
  about: item.about,
  where,
  href: `/feature-list#${featureAnchor(item.name)}`,
  keywords: item.keywords,
  modes: item.modes,
  badge: item.on ? item.group.label : "Off",
});

/** A piece of a feature is found by itself, and says which feature it is a piece of. */
export const featureEntries = ({ sections }: Pick<FeatureListResponse, "sections">): SearchEntry[] =>
  sections.flatMap(({ name, items }) =>
    items.flatMap((item) => [featureEntry(item, name), ...item.parts.map((part) => featureEntry(part, item.name))]),
  );

const pageEntry = ({ href, name, about, keywords }: PanelPage, where: string): SearchEntry => ({
  id: `page-${href}`,
  name,
  about,
  where,
  href,
  keywords,
  modes: [],
  badge: null,
});

const PAGES: readonly SearchEntry[] = [
  pageEntry(OVERVIEW, ""),
  ...SECTIONS.flatMap((section) => section.pages.map((page) => pageEntry(page, section.name))),
];

const SETTINGS: readonly SearchEntry[] = SETTINGS_TABS.flatMap((tab) => [
  {
    id: `setting-${tab.key}`,
    name: tab.label,
    about: tab.about,
    where: "Settings",
    href: settingsHref(tab),
    keywords: tab.keywords,
    modes: [],
    badge: null,
  },
  ...tab.fields.map((field) => ({
    id: `setting-${tab.key}-${field.key}`,
    name: field.label,
    about: field.about,
    where: tab.label,
    href: settingsHref(tab, field),
    keywords: "",
    modes: [],
    badge: null,
  })),
]);

/** Features stand first when nothing else answers better: they are what the search is mostly for. */
export function search(query: string, features: readonly SearchEntry[]): SearchGroup[] {
  if (wordsOf(query).length === 0) return [{ name: "Pages", entries: PAGES.map((page) => ({ ...page, by: null })) }];
  return [
    { name: "Features", results: scored(features, query) },
    { name: "Pages", results: scored(PAGES, query) },
    { name: "Settings", results: scored(SETTINGS, query) },
  ]
    .filter(({ results }) => results.length > 0)
    .sort((a, b) => (b.results[0]?.score ?? 0) - (a.results[0]?.score ?? 0))
    .map(({ name, results }) => ({ name, entries: results.map(({ entry }) => entry) }));
}
