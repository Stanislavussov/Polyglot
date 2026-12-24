import type { ServiceContainer } from "../../ports/container.js";
import { type SaveReadyEntryDeps, saveReadyEntry } from "../vocabulary/save-ready-entry.js";
import { seededRandom, shuffled } from "../word-snake/board.js";
import { type Passport, passports } from "./passports.js";
import {
  CUSTOMS_LEVELS,
  type CustomsLevel,
  type CustomsSession,
  createCustomsSession,
  customsLanguage,
} from "./session.js";

export type WordCustomsDeps = Pick<ServiceContainer, "userRepository" | "vocabularyRepository" | "languageCache">;

export const CUSTOMS_ITEMS_PER_GAME = 10;
/** Enough real passports that "it is always a fake" does not win. */
const REAL_PER_GAME = 4;

export interface CustomsRequest {
  /** The level the learner wants to learn; without one, the level set for the language. */
  level?: CustomsLevel;
  /** Played before, oldest first: they come after the words not played yet. */
  seen?: readonly string[];
  /** Missed in an earlier game: they come first. */
  again?: readonly string[];
}

export interface CustomsGame {
  session: CustomsSession;
  language: string;
  level: CustomsLevel;
}

/** Below B1 the easiest set is the nearest one, above C1 the hardest. */
export function nearestLevel(stated: string | undefined): CustomsLevel {
  const level = stated?.trim().toUpperCase() ?? "";
  const known = CUSTOMS_LEVELS.find((one) => one === level);
  return known ?? (level.startsWith("C") ? "C1" : "B1");
}

/** A game of ready-made passports, or null when there is no set for the learner's languages. */
export async function startWordCustoms(
  deps: WordCustomsDeps,
  userId: number,
  now: Date,
  { level: asked, seen = [], again = [] }: CustomsRequest = {},
): Promise<CustomsGame | null> {
  const [settings, levels] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
  ]);
  const nativeLang = settings?.nativeLang;
  const language = customsLanguage(settings?.learningLangs ?? [], nativeLang);
  if (!language || !nativeLang) return null;
  const level = asked ?? nearestLevel(levels.find((one) => one.languageCode === language)?.proficiencyLevel);

  const rng = seededRandom(`${userId}:${now.toISOString().slice(0, 10)}:${level}:${seen.join()}`);
  const dealt = shuffled(pick(passports(level, language, nativeLang), seen, again, rng), rng);
  const sourceLang = deps.languageCache.getLang(language);
  const items = await Promise.all(
    dealt.map(async (passport) => {
      const kept = sourceLang
        ? await deps.vocabularyRepository.findByOriginalAndSource(userId, passport.id, sourceLang.id)
        : null;
      return { ...passport, entryId: kept?.id ?? null };
    }),
  );
  return { session: createCustomsSession(items), language, level };
}

function pick(
  all: readonly Passport[],
  seen: readonly string[],
  again: readonly string[],
  rng: () => number,
): Passport[] {
  const missed = new Set(again);
  const played = new Map(seen.map((id, index) => [id, index]));
  const rank = ({ id }: Passport): number => (missed.has(id) ? -2 : (played.get(id) ?? -1));
  const queue = shuffled([...all], rng).sort((a, b) => rank(a) - rank(b));
  const real = queue.filter(({ forged }) => !forged);
  const fakes = queue.filter(({ forged }) => forged);
  return [...real.slice(0, REAL_PER_GAME), ...fakes.slice(0, CUSTOMS_ITEMS_PER_GAME - REAL_PER_GAME)].map((passport) =>
    // A fake met before may come back honest: otherwise "this word is the fake one" is all a learner has to remember.
    passport.forged && played.has(passport.id) && rng() < 0.5 ? { ...passport, forged: null } : passport,
  );
}

/** Saves a word of the game, or finds the entry the learner already has. The client only names it: the text is the set's. */
export async function saveCustomsWord(
  deps: SaveReadyEntryDeps & Pick<ServiceContainer, "userRepository">,
  { userId, id, plan }: { userId: number; id: string; plan?: string },
): Promise<number | null> {
  const settings = await deps.userRepository.getSettings(userId);
  const nativeLang = settings?.nativeLang;
  const language = customsLanguage(settings?.learningLangs ?? [], nativeLang);
  if (!language || !nativeLang) return null;
  const word = CUSTOMS_LEVELS.flatMap((level) => passports(level, language, nativeLang)).find((one) => one.id === id);
  if (!word) return null;
  return saveReadyEntry(deps, {
    userId,
    text: word.id,
    lang: language,
    inputType: word.id.includes(" ") ? "phrase" : "word",
    translations: [{ lang: nativeLang, text: word.meaning }],
    ...(plan ? { plan } : {}),
  });
}
