import { createRequire } from "node:module";
import { type SaveReadyEntryDeps, saveReadyEntry } from "../vocabulary/save-ready-entry.js";
import {
  CLUES_PER_STORY,
  DENIALS,
  LOCK_LANGS,
  type LockBook,
  type LockLang,
  lockSentenceId,
  lockWordId,
  STORIES,
  STORY_DIALS,
  STORY_OPTIONS,
  type Story,
  storySentence,
} from "./lock-books.js";
import { fullPhrase, phraseWords, type RunPhrase } from "./run-phrases.js";
import { fullPair, type WordPair } from "./slope-pairs.js";

const require = createRequire(import.meta.url);

/** The games that ship phrases of their own instead of dealing the learner's words. */
export type PhraseGame = "run" | "slope" | "lock" | "radio";

interface SpokenPhrase {
  lang: string;
  text: string;
}

interface GamePhrase extends SpokenPhrase {
  inputType: "word" | "phrase" | "sentence";
  meanings: Readonly<Record<string, string>>;
}

const LOCK_BOOKS = Object.fromEntries(
  LOCK_LANGS.map((lang) => [lang, require(`./datasets/lock-books/${lang}.json`)]),
) as Readonly<Record<LockLang, LockBook>>;

const everyStory = <T>(read: (lang: LockLang, story: Story) => T[]): T[] =>
  LOCK_LANGS.flatMap((lang) => STORIES.flatMap((story) => read(lang, story)));

const lockWord = (lang: LockLang, story: Story, dial: number, option: number): string =>
  LOCK_BOOKS[lang][story].dials[dial]?.dictionary[option] ?? "";
/** "This morning", "a new employee": said in several words, they are no dictionary headword in any language. */
const LOCK_PHRASES: ReadonlySet<string> = new Set(["doctor-1-0", "doctor-1-2", "doctor-1-3", "work-0-3"]);

/** The sentences on the locks are spoken but not saved: only the words of the dials are. */
const LOCK_SENTENCES: ReadonlyMap<string, SpokenPhrase> = new Map(
  everyStory((lang, story) =>
    Array.from({ length: CLUES_PER_STORY + DENIALS }, (_, id): [string, SpokenPhrase] => [
      lockSentenceId(lang, story, id),
      { lang, text: storySentence(LOCK_BOOKS[lang][story], id) },
    ]),
  ),
);

const RUN_PHRASES: ReadonlyMap<string, GamePhrase> = new Map(
  (require("./datasets/run-phrases.json") as RunPhrase[]).map((phrase) => [
    phrase.id,
    { lang: "en", text: fullPhrase(phrase), inputType: "sentence", meanings: phrase.hints },
  ]),
);

const PHRASES: Readonly<Record<PhraseGame, ReadonlyMap<string, GamePhrase>>> = {
  run: RUN_PHRASES,
  // The radio says the same sentences: every one of them is already recorded.
  radio: RUN_PHRASES,
  slope: new Map(
    (require("./datasets/slope-pairs.json") as WordPair[]).map((pair) => [
      pair.id,
      { lang: "en", text: fullPair(pair), inputType: "phrase", meanings: pair.meanings },
    ]),
  ),
  lock: new Map(
    everyStory((lang, story) =>
      STORY_DIALS.flatMap((dial) =>
        Array.from({ length: STORY_OPTIONS }, (_, option): [string, GamePhrase] => [
          lockWordId(lang, story, dial, option),
          {
            lang,
            text: lockWord(lang, story, dial, option),
            inputType: LOCK_PHRASES.has(`${story}-${dial}-${option}`) ? "phrase" : "word",
            meanings: Object.fromEntries(LOCK_LANGS.map((into) => [into, lockWord(into, story, dial, option)])),
          },
        ]),
      ),
    ),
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
  const phrases = ids.flatMap((id) => {
    const phrase = PHRASES[game].get(id);
    return phrase ? [{ id, ...phrase }] : [];
  });
  const saved = await Promise.all(
    [...new Set(phrases.map(({ lang }) => lang))].map(async (lang) => {
      const source = deps.languageCache.getLang(lang);
      if (!source) return [];
      const own = new Set(await deps.vocabularyRepository.findOriginalsByUserAndSource(userId, source.id));
      return phrases.filter((phrase) => phrase.lang === lang && own.has(phrase.text)).map(({ id }) => id);
    }),
  );
  return saved.flat();
}

/**
 * Saves a phrase of a game, or finds the entry the learner already has for it. Null when there is no such phrase, when
 * the learner does not study its language, or when it has no meaning in their own one.
 */
export async function saveGamePhrase(
  deps: SaveReadyEntryDeps,
  { userId, game, id, plan }: GamePhrasesInput & { id: string; plan?: string },
): Promise<number | null> {
  const settings = await deps.userRepository.getSettings(userId);
  const phrase = PHRASES[game].get(id);
  if (!phrase || !settings?.learningLangs.includes(phrase.lang) || settings.nativeLang === phrase.lang) return null;
  const meaning = phrase.meanings[settings.nativeLang];
  if (!meaning) return null;
  return saveReadyEntry(deps, {
    userId,
    text: phrase.text,
    lang: phrase.lang,
    inputType: phrase.inputType,
    translations: [{ lang: settings.nativeLang, text: meaning }],
    ...(plan ? { plan } : {}),
  });
}

/** A sentence of a riddle or a word of its lock, to be spoken; null for an unknown id or a language not studied. */
export async function lockSpeech(
  { userRepository }: Pick<SaveReadyEntryDeps, "userRepository">,
  userId: number,
  id: string,
): Promise<SpokenPhrase | null> {
  const spoken = LOCK_SENTENCES.get(id) ?? PHRASES.lock.get(id);
  if (!spoken) return null;
  const settings = await userRepository.getSettings(userId);
  return settings?.learningLangs.includes(spoken.lang) ? { lang: spoken.lang, text: spoken.text } : null;
}

/** The phrase a word was heard in, so its card is made for the meaning it has there. Null for a word that is not in it. */
export function phraseAround(game: PhraseGame, id: string, word: string): string | null {
  const text = PHRASES[game].get(id)?.text;
  return text && phraseWords(text).includes(word) ? text : null;
}
