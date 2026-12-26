/**
 * The words of a day on the Ascent, against Postgres (joins and anti-joins nothing else can prove):
 * - a word is unlearnt until an answer that shows it is known; `again` is none, nor is a description not
 *   understood; an answer older than the grades is one;
 * - learnt in the stretch that holds its first such answer, repeated in any later one;
 * - a description not understood repeats nothing either: the word is still due, and must not be counted twice;
 * - several answers, or several languages of one word, count once;
 * - only a word learnt before is due to be repeated; somebody else's words are not counted;
 * - a word that comes due after the first answer of the day waits for tomorrow: counted at once, it opened a finished
 *   part of the day again. Before any answer the day counts what is due by now;
 * - the cards dealt for repeating are the words counted as due, not the unlearnt ones that are due as well.
 */
import { expect, it } from "vitest";
import { getDb } from "../connection.js";
import { languageRepository } from "../repositories/language.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { vocabularyRepository } from "../repositories/vocabulary.repository.js";
import { wordReviewLog } from "../schema.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

const DAY = 24 * 60 * 60 * 1000;
const START = new Date("2026-12-26T00:00:00Z");
const NOW = new Date("2026-12-26T12:00:00Z");
const TODAY = { start: START, end: new Date(START.getTime() + DAY) };
const YESTERDAY = new Date(START.getTime() - DAY / 2);
const THIS_MORNING = new Date(START.getTime() + DAY / 3);

type Answer = [at: Date, rating: "again" | "good" | null, game?: "explain"];

it("tells the words to learn, learnt, repeated and due apart", async () => {
  const ids = await Promise.all(
    ["de", "ru", "en"].map(async (code) => {
      const lang = await languageRepository.findByCode(code);
      if (!lang) throw new Error(`Expected seeded language '${code}' to exist on the migrated branch`);
      return lang.id;
    }),
  );
  const [de, ru, en] = ids as [number, number, number];
  const newUser = async () => (await userRepository.create({ telegramId: uniqueTelegramId(), username: "day" })).id;
  const userId = await newUser();
  const stranger = await newUser();

  const seed = async (owner: number, original: string, dueDate: Date, answers: Answer[]) => {
    const entry = await vocabularyRepository.create(owner, {
      original,
      sourceLangId: de,
      inputType: "word",
      translations: [ru, en].map((targetLangId) => ({
        targetLangId,
        text: `${original}-${targetLangId}`,
        details: { synonyms: [], examples: [] },
      })),
    });
    for (const { id } of entry.translations) {
      await vocabularyRepository.updateSrsState(id, { easeFactor: 2.5, interval: 1, reviewCount: 1, dueDate });
    }
    for (const [reviewedAt, rating, sessionType = "web"] of answers) {
      await getDb().insert(wordReviewLog).values({ userId: owner, entryId: entry.id, sessionType, rating, reviewedAt });
    }
    return entry.id;
  };

  const nextDay = new Date(NOW.getTime() + DAY);
  const untouched = await seed(userId, "unberührt", YESTERDAY, []);
  const forgotten = await seed(userId, "vergessen", YESTERDAY, [
    [THIS_MORNING, "again"],
    [THIS_MORNING, null, "explain"],
  ]);
  await seed(userId, "gelernt", nextDay, [
    [YESTERDAY, "again"],
    [THIS_MORNING, "good"],
    [THIS_MORNING, "good"],
  ]);
  await seed(userId, "wiederholt", nextDay, [
    [YESTERDAY, "good"],
    [THIS_MORNING, "again"],
    [THIS_MORNING, "good"],
  ]);
  await seed(userId, "alt", nextDay, [
    [YESTERDAY, null],
    [THIS_MORNING, "good"],
  ]);
  const due = await seed(userId, "fällig", YESTERDAY, [
    [YESTERDAY, "good"],
    [THIS_MORNING, null, "explain"],
  ]);
  const later = await seed(userId, "später", new Date(THIS_MORNING.getTime() + 1), [[YESTERDAY, "good"]]);
  await seed(stranger, "fremd", YESTERDAY, [[THIS_MORNING, "good"]]);

  expect(await vocabularyRepository.countForDay(userId, NOW, TODAY)).toEqual({
    due: 1,
    repeated: 2,
    unlearnt: 2,
    learnt: 1,
  });
  const tomorrow = { start: TODAY.end, end: new Date(TODAY.end.getTime() + DAY) };
  expect(await vocabularyRepository.countForDay(userId, TODAY.end, tomorrow)).toMatchObject({ due: 2, repeated: 0 });
  const cards = await vocabularyRepository.findUnlearnt(userId, 10);
  expect([...new Set(cards.map(({ entryId }) => entryId))]).toEqual([forgotten, untouched]);
  const toRepeat = await vocabularyRepository.findDueLearnt(userId, NOW, 10);
  expect([...new Set(toRepeat.map(({ entryId }) => entryId))]).toEqual([due, later]);
});
