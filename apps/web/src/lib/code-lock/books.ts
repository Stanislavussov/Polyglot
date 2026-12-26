import {
  type LockBook,
  type LockLang,
  lockWordId,
  STORY_DIALS,
  STORY_OPTIONS,
  type Story,
  type StoryText,
  storySentence,
} from "@polyglot/core/lock-books";
import { shallowReactive } from "vue";
import { loadPart } from "../load-part";
import type { PlayedPhrase } from "../use-game-phrases";
import type { LockClue, Theme } from "./puzzle";
import { say, sayCode } from "./sayings";

/** Read one language at a time: a learner needs two of the eleven, their own and the one they study. */
const FILES: Record<LockLang, () => Promise<{ default: LockBook }>> = {
  en: () => import("@polyglot/core/lock-books/en.json"),
  ru: () => import("@polyglot/core/lock-books/ru.json"),
  uk: () => import("@polyglot/core/lock-books/uk.json"),
  es: () => import("@polyglot/core/lock-books/es.json"),
  fr: () => import("@polyglot/core/lock-books/fr.json"),
  de: () => import("@polyglot/core/lock-books/de.json"),
  it: () => import("@polyglot/core/lock-books/it.json"),
  pt: () => import("@polyglot/core/lock-books/pt.json"),
  pl: () => import("@polyglot/core/lock-books/pl.json"),
  cs: () => import("@polyglot/core/lock-books/cs.json"),
  kk: () => import("@polyglot/core/lock-books/kk.json"),
};
const books = shallowReactive<Partial<Record<LockLang, LockBook>>>({});

export async function loadBooks(langs: readonly LockLang[]): Promise<void> {
  await Promise.all(
    langs.map(async (lang) => {
      books[lang] ??= (await loadPart(`lock-book-${lang}`, FILES[lang])).default;
    }),
  );
}

export const storyText = (theme: Theme, lang: LockLang): StoryText | null =>
  theme === "numbers" ? null : (books[lang]?.[theme] ?? null);

export function sayClue(clue: LockClue, lang: LockLang): string {
  if (clue.kind !== "story") return say(clue, lang);
  const text = storyText(clue.story, lang);
  return text ? storySentence(text, clue.id) : "";
}

/** The answer in words: "four, seven, four", or "the son · the cake · in the garage". */
export function sayAnswer(theme: Theme, code: readonly number[], lang: LockLang): string {
  const text = storyText(theme, lang);
  return text ? code.map((option, dial) => text.dials[dial]?.words[option] ?? "").join(" · ") : sayCode(code, lang);
}

/** The twelve words of a riddle's lock as a dictionary holds them. `savable`: the learner studies `lang` and speaks `into`. */
export function lockWords(story: Story, lang: LockLang, into: LockLang, savable: boolean): PlayedPhrase[] {
  const word = (code: LockLang, dial: number, option: number): string =>
    storyText(story, code)?.dials[dial]?.dictionary[option] ?? "";
  return STORY_DIALS.flatMap((dial) =>
    Array.from({ length: STORY_OPTIONS }, (_, option) => ({
      id: lockWordId(lang, story, dial, option),
      lang,
      text: word(lang, dial, option),
      ...(into === lang ? {} : { meaning: { lang: into, text: word(into, dial, option) } }),
      savable,
    })),
  );
}
