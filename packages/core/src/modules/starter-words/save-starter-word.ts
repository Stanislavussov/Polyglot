import { type SaveReadyEntryDeps, saveReadyEntry } from "../vocabulary/save-ready-entry.js";
import type { StarterWord } from "./starter-words.js";

export interface SaveStarterWordInput {
  userId: number;
  word: StarterWord;
  learningLang: string;
  nativeLang: string;
  plan?: string;
}

/** Saves a ready-made word, or finds the entry the learner already has for it. */
export function saveStarterWord(deps: SaveReadyEntryDeps, input: SaveStarterWordInput): Promise<number | null> {
  const { userId, word, learningLang, nativeLang, plan } = input;
  return saveReadyEntry(deps, {
    userId,
    text: word.text,
    lang: learningLang,
    inputType: word.kind,
    translations: [{ lang: nativeLang, text: word.translation }],
    ...(plan ? { plan } : {}),
  });
}
