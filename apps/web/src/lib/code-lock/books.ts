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
import type { PlayedPhrase } from "../learn-types";
import type { LockClue, Theme } from "./puzzle";
import { say, sayCode } from "./sayings";

/** The books read so far: a learner needs two of the eleven, their own and the one they study. */
export type LockBooks = Readonly<Partial<Record<LockLang, LockBook>>>;

export const storyText = (books: LockBooks, theme: Theme, lang: LockLang): StoryText | null =>
  theme === "numbers" ? null : (books[lang]?.[theme] ?? null);

export function sayClue(books: LockBooks, clue: LockClue, lang: LockLang): string {
  if (clue.kind !== "story") return say(clue, lang);
  const text = storyText(books, clue.story, lang);
  return text ? storySentence(text, clue.id) : "";
}

/** The answer in words: "four, seven, four", or "the son · the cake · in the garage". */
export function sayAnswer(books: LockBooks, theme: Theme, code: readonly number[], lang: LockLang): string {
  const text = storyText(books, theme, lang);
  return text ? code.map((option, dial) => text.dials[dial]?.words[option] ?? "").join(" · ") : sayCode(code, lang);
}

/** The twelve words of a riddle's lock as a dictionary holds them. `savable`: the learner studies `lang` and speaks `into`. */
export function lockWords(
  books: LockBooks,
  story: Story,
  { lang, into, savable }: { lang: LockLang; into: LockLang; savable: boolean },
): PlayedPhrase[] {
  const word = (code: LockLang, dial: number, option: number): string =>
    storyText(books, story, code)?.dials[dial]?.dictionary[option] ?? "";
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
