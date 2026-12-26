/**
 * Snake word game — real-DB integration tests.
 *
 * Drives the game the way an app will: the learner's dictionary, studied languages and
 * stated level live in Postgres, `startWordSnake` reads them through the real repositories,
 * and the dealt game is played to the end through `playSnake`. Ready-made words fill the places the dictionary
 * leaves empty, always after the learner's own. Every test owns its user.
 */
import { playSnake, type SnakeSession, snakeSummary, startWordSnake } from "@polyglot/core";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../connection.js";
import { getAllLangs, loadLanguageCache } from "../language-cache.js";
import { languageRepository } from "../repositories/language.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { vocabularyRepository } from "../repositories/vocabulary.repository.js";
import { wordPickerRunRepository } from "../repositories/word-picker-run.repository.js";
import { wordReviewRepository } from "../repositories/word-review.repository.js";
import { vocabularyTranslations } from "../schema.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

const deps = {
  vocabularyRepository,
  userRepository,
  wordReviewRepository,
  wordPickerRunRepository,
  languageCache: { getAllLangs },
};
const NOW = new Date("2026-12-21T09:00:00Z");

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}' to exist on the migrated branch`);
  return lang.id;
}

async function learner(level: string): Promise<number> {
  const user = await userRepository.create({ telegramId: uniqueTelegramId(), username: "snake-test" });
  await userRepository.updateSettings(user.id, { interfaceLang: "ru", nativeLang: "ru", learningLangs: ["en"] });
  await userRepository.setLanguageLevel(user.id, "en", level);
  return user.id;
}

const ownWords = (game: SnakeSession | null) => game?.items.filter((item) => item.entryId !== null) ?? [];

interface Saved {
  original: string;
  text: string;
  inputType?: "word" | "phrase" | "sentence";
  unverified?: boolean;
  /** Days from NOW; negative is due. Left as created (due tomorrow) when omitted. */
  dueInDays?: number;
}

async function save(userId: number, words: Saved[]): Promise<void> {
  const en = await langId("en");
  const ru = await langId("ru");
  for (const w of words) {
    const entry = await vocabularyRepository.create(userId, {
      original: w.original,
      sourceLangId: en,
      inputType: w.inputType ?? (w.original.includes(" ") ? "phrase" : "word"),
      unverified: w.unverified,
      translations: [{ targetLangId: ru, text: w.text, details: { synonyms: [], examples: [] } }],
    });
    if (w.dueInDays !== undefined) {
      await getDb()
        .update(vocabularyTranslations)
        .set({ srsDueDate: new Date(NOW.getTime() + w.dueInDays * 86_400_000) })
        .where(eq(vocabularyTranslations.entryId, entry.id));
    }
  }
}

const DICTIONARY: Saved[] = [
  { original: "break the ice", text: "растопить лёд" },
  { original: "give up", text: "сдаваться", dueInDays: -1 },
  { original: "weather", text: "погода", dueInDays: -3 },
  { original: "bottle", text: "бутылка" },
  { original: "neighbourhood", text: "район", dueInDays: -2 },
  { original: "I like green tea", text: "я люблю зелёный чай", dueInDays: -6 },
  { original: "I would like some tea", text: "я бы выпил чаю", inputType: "sentence", dueInDays: -5 },
  { original: "blorf", text: "блорф", unverified: true, dueInDays: -4 },
];

function playToTheEnd(game: SnakeSession): SnakeSession {
  let current = game;
  while (current.board) {
    const [first, ...rest] = current.board.path;
    for (const action of [
      { type: "start" as const, cell: first as number },
      ...rest.map((cell) => ({ type: "enter" as const, cell })),
      { type: "release" as const },
    ]) {
      current = playSnake(current, action).session;
    }
  }
  return current;
}

describe("Snake word game (integration)", () => {
  beforeAll(async () => {
    await loadLanguageCache();
  });

  // @business The daily game reviews the learner's own words, oldest-due first, at the level they stated.
  it("deals today's game from the learner's own words and phrases, single words first", async () => {
    const userId = await learner("B1");
    await save(userId, DICTIONARY);

    const game = await startWordSnake(deps, userId, NOW);

    expect(game?.languageCode).toBe("en");
    expect(game?.level).toBe("B1");
    expect(ownWords(game).map(({ answer, clue, kind }) => ({ answer, clue, kind }))).toEqual([
      { answer: "weather", clue: "погода", kind: "word" },
      { answer: "bottle", clue: "бутылка", kind: "word" },
      { answer: "give up", clue: "сдаваться", kind: "phrasal_verb" },
      { answer: "break the ice", clue: "растопить лёд", kind: "expression" },
    ]);
    expect(ownWords(game)).toHaveLength(4);
    expect(game?.items).toHaveLength(10);
  });

  it("follows the level the learner set: shorter words for a beginner, longer for an advanced learner", async () => {
    const userId = await learner("A2");
    await save(userId, DICTIONARY);
    const beginner = await startWordSnake(deps, userId, NOW);
    expect(ownWords(beginner).map((i) => i.answer)).toEqual(["bottle", "give up", "break the ice"]);

    await userRepository.setLanguageLevel(userId, "en", "C1");
    const advanced = await startWordSnake(deps, userId, NOW);
    expect(advanced?.level).toBe("C1");
    expect(ownWords(advanced).map((i) => i.answer)).toContain("weather");
    expect(ownWords(advanced).map((i) => i.answer)).not.toContain("neighbourhood");
  });

  it("never shows another learner's words: an empty dictionary gets ready-made ones only", async () => {
    const other = await learner("B1");
    await save(other, DICTIONARY);
    const newcomer = await learner("B1");

    const game = await startWordSnake(deps, newcomer, NOW);
    expect(game?.items).toHaveLength(10);
    expect(ownWords(game)).toEqual([]);
  });

  it("deals the same boards when reopened the same day", async () => {
    const userId = await learner("B1");
    await save(userId, DICTIONARY);
    expect(await startWordSnake(deps, userId, NOW)).toEqual(await startWordSnake(deps, userId, NOW));
  });

  it("plays the dealt game to the end, every item solvable on its board", async () => {
    const userId = await learner("B1");
    await save(userId, DICTIONARY);
    const game = await startWordSnake(deps, userId, NOW);
    if (!game) throw new Error("expected a game");

    const end = playToTheEnd(game);

    expect(snakeSummary(end)).toMatchObject({ total: 10, solved: 10, helped: 0, skipped: 0 });
  });
});
