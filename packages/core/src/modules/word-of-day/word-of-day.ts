import type { UserLanguageSettings, UserLearningLanguage, UserRepository } from "../../ports/user.repository.js";
import type { DailyWord, DailyWordText, WordOfDayRepository } from "../../ports/word-of-day.repository.js";
import { localDayKey } from "../momentum/momentum.math.js";
import { keepReadyEntry, type SaveReadyEntryDeps } from "../vocabulary/save-ready-entry.js";
import { wordKey } from "../word-explain/rules.js";
import { DAILY_WORD_LEVELS, DAILY_WORDS_PER_LEVEL } from "./daily-words.js";

/** The level every learning language starts at (schema default). */
const DEFAULT_LEVEL = "B1";
const DAY_MS = 24 * 60 * 60 * 1000;
/** A shown word comes back no sooner: with few new words left at the level, the next level fills in. */
const REST_DAYS = 30;

export interface WordOfDayDeps {
  wordOfDayRepository: Omit<WordOfDayRepository, "putAll">;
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

/**
 * Today's word: of the level the learner aims for and new to them. Null when their languages have none.
 * The choice is written down, so saving the word does not swap it for another one the same day.
 */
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
  const today = localDayKey(settings.timezone, now);
  const day = Date.parse(today) / DAY_MS;
  const lang = langs[day % langs.length] as string;
  const goalLevel = goalLevelOf(levels, lang);

  const shown = await deps.wordOfDayRepository.findShown(userId, today);
  const stillFits = shown?.lang === lang && shown.goalLevel === goalLevel;
  const dailyWordId = stillFits
    ? shown.dailyWordId
    : await chooseWord(deps, { userId, lang, goalLevel, today, turn: Math.floor(day / langs.length) });
  const row = dailyWordId === null ? null : await deps.wordOfDayRepository.findById(dailyWordId);
  const word = row && inLanguages(row, lang, settings);
  if (word && !stillFits)
    await deps.wordOfDayRepository.markShown(userId, today, { dailyWordId: word.id, lang, goalLevel });
  return word;
}

/** The stored level is the one the learner wants to reach: that is what the bot asks for (`chooseProficiencyLevel`). */
function goalLevelOf(levels: readonly UserLearningLanguage[], lang: string): string {
  const stated = levels
    .find((level) => level.languageCode === lang)
    ?.proficiencyLevel.trim()
    .toUpperCase();
  return stated && DAILY_WORD_LEVELS.includes(stated) ? stated : DEFAULT_LEVEL;
}

interface Choice {
  userId: number;
  lang: string;
  goalLevel: string;
  today: string;
  /** How many days this language has had, so that an unseen level is walked through in order. */
  turn: number;
}

async function chooseWord(deps: WordOfDayDeps, choice: Choice): Promise<number | null> {
  const { userId, lang, goalLevel, today, turn } = choice;
  const repository = deps.wordOfDayRepository;
  const [metTexts, lastShown] = await Promise.all([
    repository.listMetTexts(userId, lang),
    repository.listLastShown(userId, lang, today),
  ]);
  const met = new Set(metTexts.map(wordKey));
  const lastDayOf = new Map(lastShown.map((shown) => [shown.dailyWordId, shown.day]));
  const restedSince = new Date(Date.parse(today) - REST_DAYS * DAY_MS).toISOString().slice(0, 10);

  const stepsFromTurn = ({ position }: DailyWordText) =>
    (((position - turn) % DAILY_WORDS_PER_LEVEL) + DAILY_WORDS_PER_LEVEL) % DAILY_WORDS_PER_LEVEL;
  // Never shown first, then the longest ago.
  const next = (words: DailyWordText[]): number | null =>
    words.sort(
      (a, b) =>
        (lastDayOf.get(a.id) ?? "").localeCompare(lastDayOf.get(b.id) ?? "") || stepsFromTurn(a) - stepsFromTurn(b),
    )[0]?.id ?? null;

  const goalWords = await repository.listTexts(goalLevel, lang);
  for (const level of DAILY_WORD_LEVELS.slice(DAILY_WORD_LEVELS.indexOf(goalLevel))) {
    const words = level === goalLevel ? goalWords : await repository.listTexts(level, lang);
    const fresh = words.filter(({ id, text }) => !met.has(wordKey(text)) && (lastDayOf.get(id) ?? "") < restedSince);
    if (fresh.length > 0) return next(fresh);
  }
  return next(goalWords);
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
