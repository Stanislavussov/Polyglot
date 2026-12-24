import { shallowReactive } from "vue";
import { loadPart } from "../load-part";
import type { LockLang } from "./numbers";
import type { LockClue, Theme } from "./puzzle";
import { say, sayCode } from "./sayings";
import { denied, type Story } from "./stories";

interface StoryDial {
  /** The question the dial answers. */
  name: string;
  /** In the form the sentence `not` needs: "in the kitchen", "mit dem Zug". */
  words: readonly string[];
  /** "It is not {x}." */
  not: string;
}

export interface StoryText {
  intro: string;
  dials: readonly StoryDial[];
  /** One sentence for every rule in `RULES`, in the same order. */
  clues: readonly string[];
}

export type Book = Readonly<Record<Story, StoryText>>;

/** Read one language at a time: a learner needs two of the eleven, their own and the one they study. */
const FILES = import.meta.glob<Book>("./books/*.json", { import: "default" });
const books = shallowReactive<Partial<Record<LockLang, Book>>>({});

export async function loadBooks(langs: readonly LockLang[]): Promise<void> {
  await Promise.all(
    langs.map(async (lang) => {
      const read = FILES[`./books/${lang}.json`];
      if (!books[lang] && read) books[lang] = await loadPart(`lock-book-${lang}`, read);
    }),
  );
}

export const storyText = (theme: Theme, lang: LockLang): StoryText | null =>
  theme === "numbers" ? null : (books[lang]?.[theme] ?? null);

export function sayClue(clue: LockClue, lang: LockLang): string {
  if (clue.kind !== "story") return say(clue, lang);
  const text = storyText(clue.story, lang);
  const not = denied(clue.id);
  if (!not) return text?.clues[clue.id] ?? "";
  const dial = text?.dials[not.dial];
  return dial?.not.replace("{x}", dial.words[not.option] ?? "") ?? "";
}

/** The answer in words: "four, seven, four", or "the son · the cake · in the garage". */
export function sayAnswer(theme: Theme, code: readonly number[], lang: LockLang): string {
  const text = storyText(theme, lang);
  return text ? code.map((option, dial) => text.dials[dial]?.words[option] ?? "").join(" · ") : sayCode(code, lang);
}
