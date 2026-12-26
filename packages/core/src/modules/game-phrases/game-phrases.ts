import { createRequire } from "node:module";
import { type SaveReadyEntryDeps, saveReadyEntry } from "../vocabulary/save-ready-entry.js";
import { fullPhrase, phraseWords, type RunPhrase } from "./run-phrases.js";
import { fullPair, type WordPair } from "./slope-pairs.js";

const require = createRequire(import.meta.url);

/** The games that ship phrases of their own instead of dealing the learner's words. */
export type PhraseGame = "run" | "slope" | "radio";

interface GamePhrase {
  text: string;
  inputType: "phrase" | "sentence";
  meanings: Readonly<Record<string, string>>;
}

/** The one language these games have phrases in. */
const LANG = "en";

const RUN_PHRASES: ReadonlyMap<string, GamePhrase> = new Map(
  (require("./datasets/run-phrases.json") as RunPhrase[]).map((phrase) => [
    phrase.id,
    { text: fullPhrase(phrase), inputType: "sentence", meanings: phrase.hints },
  ]),
);

const PHRASES: Readonly<Record<PhraseGame, ReadonlyMap<string, GamePhrase>>> = {
  run: RUN_PHRASES,
  // The radio says the same sentences: every one of them is already recorded.
  radio: RUN_PHRASES,
  slope: new Map(
    (require("./datasets/slope-pairs.json") as WordPair[]).map((pair) => [
      pair.id,
      { text: fullPair(pair), inputType: "phrase", meanings: pair.meanings },
    ]),
  ),
};

export interface GamePhrasesInput {
  userId: number;
  game: PhraseGame;
}

/** Which of the phrases just played the learner's dictionary already has. */
export async function savedGamePhrases(
  deps: SaveReadyEntryDeps,
  { userId, game, ids }: GamePhrasesInput & { ids: readonly string[] },
): Promise<string[]> {
  const source = deps.languageCache.getLang(LANG);
  if (!source || ids.length === 0) return [];
  const own = new Set(await deps.vocabularyRepository.findOriginalsByUserAndSource(userId, source.id));
  return ids.filter((id) => own.has(PHRASES[game].get(id)?.text ?? ""));
}

/**
 * Saves a phrase of a game, or finds the entry the learner already has for it. Null when there is no such phrase, no
 * English among the learner's languages, or no meaning in their own one.
 */
export async function saveGamePhrase(
  deps: SaveReadyEntryDeps,
  { userId, game, id, plan }: GamePhrasesInput & { id: string; plan?: string },
): Promise<number | null> {
  const settings = await deps.userRepository.getSettings(userId);
  const phrase = PHRASES[game].get(id);
  if (!phrase || !settings?.learningLangs.includes(LANG) || settings.nativeLang === LANG) return null;
  const meaning = phrase.meanings[settings.nativeLang];
  if (!meaning) return null;
  return saveReadyEntry(deps, {
    userId,
    text: phrase.text,
    lang: LANG,
    inputType: phrase.inputType,
    translations: [{ lang: settings.nativeLang, text: meaning }],
    ...(plan ? { plan } : {}),
  });
}

/** The phrase a word was heard in, so its card is made for the meaning it has there. Null for a word that is not in it. */
export function phraseAround(game: PhraseGame, id: string, word: string): string | null {
  const text = PHRASES[game].get(id)?.text;
  return text && phraseWords(text).includes(word) ? text : null;
}
