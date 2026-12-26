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
 * - the cards dealt for repeating are the words counted as due, not the unlearnt ones that are due as well;
 * - a day is of one language: its words are those saved in it, or in the learner's own language with a translation into it.
 *   A word saved in another studied language is none, though its card has a translation as well.
 *   An answer in one language does not begin the day of another.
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

  expect(await vocabularyRepository.countForDay(userId, NOW, TODAY, "de")).toEqual({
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

it("keeps the words of one language apart from those of another", async () => {
  const ids = new Map<string, number>();
  for (const code of ["de", "ru", "en", "cs"]) {
    const lang = await languageRepository.findByCode(code);
    if (!lang) throw new Error(`Expected seeded language '${code}' to exist on the migrated branch`);
    ids.set(code, lang.id);
  }
  const idOf = (code: string) => ids.get(code) ?? 0;
  const { id: userId } = await userRepository.create({ telegramId: uniqueTelegramId(), username: "two" });
  await userRepository.updateSettings(userId, { interfaceLang: "ru", nativeLang: "ru", learningLangs: ["en", "cs"] });

  const seed = async (original: string, from: string, to: string[], learntAt?: Date, dueDate = YESTERDAY) => {
    const entry = await vocabularyRepository.create(userId, {
      original,
      sourceLangId: idOf(from),
      inputType: "word",
      translations: to.map((code) => ({
        targetLangId: idOf(code),
        text: `${original}-${code}`,
        details: { synonyms: [], examples: [] },
      })),
    });
    for (const { id } of entry.translations)
      await vocabularyRepository.updateSrsState(id, {
        easeFactor: 2.5,
        interval: 1,
        reviewCount: 1,
        dueDate,
      });
    if (learntAt)
      await getDb()
        .insert(wordReviewLog)
        .values({ userId, entryId: entry.id, sessionType: "web", rating: "good", reviewedAt: learntAt });
    return entry.id;
  };

  const english = await seed("house", "en", ["ru", "cs"]);
  const czech = await seed("dům", "cs", ["ru", "en"]);
  const own = await seed("дом", "ru", ["en"]);
  const dueLater = new Date(THIS_MORNING.getTime() + 1);
  const oldEnglish = await seed("tree", "en", ["ru", "cs"], YESTERDAY, dueLater);
  const oldCzech = await seed("strom", "cs", ["ru", "en"], YESTERDAY);
  const newCzech = await seed("les", "cs", ["ru", "en"], THIS_MORNING);
  const removed = await seed("pes", "cs", ["ru", "en"], THIS_MORNING);
  await vocabularyRepository.delete(removed, userId);

  const entriesOf = (cards: { entryId: number }[]) => [...new Set(cards.map(({ entryId }) => entryId))];
  const unlearnt = async (lang?: string) => entriesOf(await vocabularyRepository.findUnlearnt(userId, 50, lang));
  expect(await unlearnt("en")).toEqual([own, english]);
  expect(await unlearnt("cs")).toEqual([czech]);
  expect(await unlearnt()).toEqual([own, czech, english]);
  const toRepeat = async (lang: string) => entriesOf(await vocabularyRepository.findDueLearnt(userId, NOW, 50, lang));
  expect(await toRepeat("en")).toEqual([oldEnglish]);
  expect(await toRepeat("cs")).toEqual([oldCzech, newCzech]);

  expect(await vocabularyRepository.countForDay(userId, NOW, TODAY, "en")).toEqual({
    due: 1,
    repeated: 0,
    unlearnt: 2,
    learnt: 0,
  });
  expect(await vocabularyRepository.countForDay(userId, NOW, TODAY, "cs")).toEqual({
    due: 2,
    repeated: 0,
    unlearnt: 1,
    // The word removed since then was learnt today all the same.
    learnt: 2,
  });
  const lately = [new Date(Date.now() - DAY), new Date(Date.now() + DAY)] as const;
  expect(await vocabularyRepository.countAddedBetween(userId, ...lately, "en")).toBe(3);
  expect(await vocabularyRepository.countAddedBetween(userId, ...lately, "cs")).toBe(3);
});
