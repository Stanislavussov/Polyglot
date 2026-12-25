import { createRequire } from "node:module";
import { type SaveReadyEntryDeps, saveReadyEntry } from "../vocabulary/save-ready-entry.js";
import type { Meme } from "./memes.js";
import { fullPhrase, type RunPhrase } from "./run-phrases.js";
import { fullPair, type WordPair } from "./slope-pairs.js";

const require = createRequire(import.meta.url);

/** The games, and the memes, that ship phrases of their own instead of dealing the learner's words. */
export type PhraseGame = "run" | "slope" | "memes";

interface GamePhrase {
  text: string;
  inputType: "word" | "phrase" | "sentence";
  meanings: Readonly<Record<string, string>>;
}

/** The one language these games have phrases in. */
const LANG = "en";

const PHRASES: Readonly<Record<PhraseGame, ReadonlyMap<string, GamePhrase>>> = {
  run: new Map(
    (require("./datasets/run-phrases.json") as RunPhrase[]).map((phrase) => [
      phrase.id,
      { text: fullPhrase(phrase), inputType: "sentence", meanings: phrase.hints },
    ]),
  ),
  slope: new Map(
    (require("./datasets/slope-pairs.json") as WordPair[]).map((pair) => [
      pair.id,
      { text: fullPair(pair), inputType: "phrase", meanings: pair.meanings },
    ]),
  ),
  memes: new Map(
    (require("./datasets/memes.json") as Meme[]).map(({ id, phrase, inputType, texts }) => [
      id,
      {
        text: phrase,
        inputType,
        meanings: Object.fromEntries(Object.entries(texts).map(([lang, { meaning }]) => [lang, meaning])),
      },
    ]),
  ),
};

/** What to say aloud: only a phrase of the set, never a text the client made up. */
export const gamePhraseText = (game: PhraseGame, id: string): string | null => PHRASES[game].get(id)?.text ?? null;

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
