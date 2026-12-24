import type { UserLanguageSettings, UserRepository } from "../../ports/user.repository.js";
import type { DailyWord, WordOfDayRepository } from "../../ports/word-of-day.repository.js";
import { localDayKey } from "../momentum/momentum.math.js";
import { keepReadyEntry, type SaveReadyEntryDeps } from "../vocabulary/save-ready-entry.js";
import { DAILY_WORDS_PER_LEVEL, isDailyWordLevel } from "./daily-words.js";

/** The level every learning language starts at (schema default). */
const DEFAULT_LEVEL = "B1";
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WordOfDayDeps {
  wordOfDayRepository: Pick<WordOfDayRepository, "findByTurn" | "findById">;
  userRepository: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
}

export interface WordOfDay {
  id: number;
  lang: string;
  text: string;
  /** The native language first, then the others the learner studies. */
  translations: { lang: string; text: string }[];
  /** What the word means, in the native language. */
  meaning: string;
  example: { target: string; native: string };
}

/** Today's word at the learner's level, or null when their languages have none. */
export async function wordOfDay(deps: WordOfDayDeps, userId: number, now: Date): Promise<WordOfDay | null> {
  const [settings, levels] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
  ]);
  if (!settings) return null;
  const langs = settings.learningLangs.filter((lang) => lang !== settings.nativeLang);
  if (langs.length === 0) return null;

  // Languages take turns day by day, and each moves to its next word only on its own day: a shared counter
  // would skip half of the words for someone who learns two.
  const day = Date.parse(localDayKey(settings.timezone, now)) / DAY_MS;
  const lang = langs[day % langs.length] as string;
  const position = Math.floor(day / langs.length) % DAILY_WORDS_PER_LEVEL;
  const stated =
    levels
      .find((level) => level.languageCode === lang)
      ?.proficiencyLevel.trim()
      .toUpperCase() ?? "";
  const row = await deps.wordOfDayRepository.findByTurn(isDailyWordLevel(stated) ? stated : DEFAULT_LEVEL, position);
  return row && inLanguages(row, lang, settings);
}

/** A word of the day by its id: a client names it, the server says what it is. */
export async function findWordOfDay(
  deps: WordOfDayDeps,
  userId: number,
  id: number,
  lang: string,
): Promise<WordOfDay | null> {
  const settings = await deps.userRepository.getSettings(userId);
  if (!settings?.learningLangs.includes(lang)) return null;
  const row = await deps.wordOfDayRepository.findById(id);
  return row && inLanguages(row, lang, settings);
}

/**
 * Saves the word with its prepared explanation, example and translations, or finds the entry the learner already has.
 * Everything a card needs was written in advance, so no AI is asked (unlike `saveReadyEntry`).
 */
export async function saveWordOfDay(
  deps: SaveReadyEntryDeps,
  userId: number,
  { text, lang, translations, meaning, example }: WordOfDay,
): Promise<number | null> {
  const kept = await keepReadyEntry(deps, {
    userId,
    text,
    lang,
    inputType: "word",
    translations,
    sourceUsage: { explanation: meaning, synonyms: [], examples: [{ context: "", ...example }] },
  });
  return kept?.entryId ?? null;
}

function inLanguages(row: DailyWord, lang: string, settings: UserLanguageSettings): WordOfDay | null {
  const { nativeLang, learningLangs } = settings;
  const text = row.texts[lang];
  if (!text || !row.texts[nativeLang] || lang === nativeLang) return null;
  const translations = [...new Set([nativeLang, ...learningLangs])].flatMap((code) => {
    const translation = code === lang ? undefined : row.texts[code];
    return translation ? [{ lang: code, text: translation }] : [];
  });
  return {
    id: row.id,
    lang,
    text,
    translations,
    meaning: row.meanings[nativeLang] ?? "",
    example: { target: row.examples[lang] ?? "", native: row.examples[nativeLang] ?? "" },
  };
}
