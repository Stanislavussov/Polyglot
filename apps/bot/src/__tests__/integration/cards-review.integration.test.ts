/**
 * Cards on spaced repetition — e2e (real dispatcher, real Postgres, fake `fetch`), Task 85.
 *
 * @business Cards is the only review surface, so every rating has to leave the same
 * evidence `/review` left: the SM-2 schedule for a due card, the notification grade, a
 * review log row. Practice ahead keeps the deck from being a dead end, but must never
 * lengthen a schedule the learner has not actually survived.
 *
 * Assertion triad: the wire (fronts, keyboards, toasts off the fake Telegram API), the
 * persisted rows (translation SRS columns, entry difficulty, `word_review_log`), and the
 * session moving on.
 */
import { botSessionRepository, getDb, getLang, vocabularyRepository } from "@polyglot/adapter-db";
import { type AIPort, type CreateVocabularyInput, t } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import {
  type BotHarness,
  type CapturedCall,
  callbackQueryUpdate,
  createBotHarness,
  messageUpdate,
} from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import type { SessionData } from "../../types.js";

const CARD_MESSAGE_ID = 900;
const DAY_MS = 24 * 60 * 60 * 1000;
const PAST = new Date("2020-01-01T00:00:00.000Z");

function langId(code: string): number {
  const lang = getLang(code);
  if (!lang) throw new Error(`language cache is not loaded (${code} missing)`);
  return lang.id;
}

function word(original: string, targets: string[] = ["en"]): CreateVocabularyInput {
  return {
    original,
    sourceLangId: langId("de"),
    inputType: "word",
    unverified: false,
    translations: targets.map((code) => ({
      targetLangId: langId(code),
      text: `${original}-${code}`,
      details: { synonyms: [], examples: [] },
    })),
  };
}

/** Saves a word and sets its only translation's schedule; returns both ids. */
async function seed(
  userId: number,
  original: string,
  schedule: { easeFactor: number; interval: number; dueDate: Date; reviewCount: number },
): Promise<{ entryId: number; translationId: number }> {
  const entry = await vocabularyRepository.create(userId, word(original));
  const translationId = entry.translations[0]!.id;
  await vocabularyRepository.updateSrsState(translationId, schedule);
  return { entryId: entry.id, translationId };
}

async function srsOf(entryId: number) {
  const entry = await vocabularyRepository.findById(entryId);
  const translation = entry?.translations[0];
  if (!entry || !translation) throw new Error(`entry ${entryId} is gone`);
  return {
    difficulty: entry.difficulty,
    easeFactor: translation.srsEaseFactor,
    interval: translation.srsInterval,
    reviewCount: translation.srsReviewCount,
    dueDate: translation.srsDueDate,
  };
}

/** `drizzle-orm` is not a dependency of `apps/bot`; the log is read through the adapter's driver. */
async function reviewLog(entryId: number): Promise<string[]> {
  const rows = await getDb().$client<Array<{ session_type: string }>>`
    select session_type from word_review_log where entry_id = ${entryId}
  `;
  return rows.map((row) => row.session_type);
}

/** What the analysis of games and modes reads: how each answer went, and how far the learner got. */
async function practiceOf(userId: number): Promise<{ ratings: string[]; steps: string[] }> {
  const db = getDb().$client;
  const ratings = await db<Array<{ rating: string }>>`
    select rating from word_review_log where user_id = ${userId} order by id
  `;
  const steps = await db<Array<{ step: string }>>`
    select event || ' ' || context as step from product_events
    where user_id = ${userId} and event like 'practice.%' order by id
  `;
  return { ratings: ratings.map((row) => row.rating), steps: steps.map((row) => row.step) };
}

/** Entry ids of the deck the session holds, in deck order. */
async function deckEntryIds(chatId: number): Promise<number[]> {
  const session = (await botSessionRepository.get(String(chatId)))?.data as SessionData | undefined;
  return (session?.cards?.deck ?? []).map((card) => card.entryId);
}

function lastScreen(sent: CapturedCall[]): { text: string; buttons: string[] } {
  const call = sent.filter((c) => c.method === "sendMessage" || c.method === "editMessageText").at(-1);
  if (!call) throw new Error("nothing was rendered");
  const markup = call.payload.reply_markup as
    | { inline_keyboard?: Array<Array<{ callback_data?: string }>> }
    | undefined;
  const buttons = (markup?.inline_keyboard ?? [])
    .flat()
    .map((button) => button.callback_data)
    .filter((data): data is string => typeof data === "string");
  return { text: String(call.payload.text ?? ""), buttons };
}

function toasts(sent: CapturedCall[]): string[] {
  return sent
    .filter((call) => call.method === "answerCallbackQuery")
    .map((call) => String((call.payload as { text?: string }).text ?? ""));
}

/** The buttons of the last message the bot touched, including a keyboard-only edit. */
function lastMarkup(sent: CapturedCall[]): string[] {
  const call = sent.filter((c) => (c.payload as { reply_markup?: unknown }).reply_markup !== undefined).at(-1);
  if (!call) throw new Error("no message carried an inline keyboard");
  const markup = call.payload.reply_markup as { inline_keyboard?: Array<Array<{ callback_data?: string }>> };
  return (markup.inline_keyboard ?? [])
    .flat()
    .map((button) => button.callback_data)
    .filter((data): data is string => typeof data === "string");
}

function shownEntryId(buttons: string[]): number {
  const data = buttons.find((button) => button.startsWith("fc:del:"));
  if (!data) throw new Error(`no fc:del button on screen: ${buttons.join(", ")}`);
  return Number(data.split(":")[2]);
}

async function tap(harness: BotHarness, chatId: number, data: string): Promise<void> {
  harness.reset();
  await harness.dispatch(callbackQueryUpdate({ chatId, fromId: chatId, messageId: CARD_MESSAGE_ID, data }));
}

async function send(harness: BotHarness, chatId: number, text: string): Promise<void> {
  harness.reset();
  await harness.dispatch(messageUpdate({ chatId, fromId: chatId, text }));
}

/** Reveal the card on screen and rate it; returns the entry it belonged to. */
async function rate(
  harness: BotHarness,
  chatId: number,
  rating: "again" | "hard" | "good" | "easy",
  translationIdOf: (entryId: number) => number,
): Promise<number> {
  await tap(harness, chatId, "fc:reveal");
  const entryId = shownEntryId(lastScreen(harness.sent).buttons);
  await tap(harness, chatId, `fc:rate:${rating}:${translationIdOf(entryId)}`);
  return entryId;
}

/** The one on-demand section this file drives; any other schema asked for is a test bug. */
const ETYMOLOGY = "Aus dem altnordischen «akkeri», das selbst auf das lateinische «ancora» zurückgeht.";

function etymologyAi(): Partial<AIPort> {
  const generateObject: AIPort["generateObject"] = async (_prompt, schema) => {
    const parsed = schema.safeParse({ etymology: ETYMOLOGY });
    if (!parsed.success) throw new Error("cards-review: an unexpected schema reached the AI stub");
    return parsed.data;
  };
  return { generateObject };
}

async function arrangeLearner(): Promise<{ telegramId: number; userId: number }> {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "ru", learningLangs: ["de", "en"] });
  return { telegramId, userId };
}

describe("Cards on spaced repetition (integration)", () => {
  it("C1: a due card rated Good writes SM-2, the notification grade and a review log row", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const due = await seed(userId, "Anker", { easeFactor: 2.5, interval: 6, dueDate: PAST, reviewCount: 2 });

    await send(harness, telegramId, "/flashcard");
    expect(lastScreen(harness.sent).text).not.toContain(t("cardsAheadNote", "en"));
    const before = Date.now();
    await rate(harness, telegramId, "good", () => due.translationId);

    const after = await srsOf(due.entryId);
    expect(after).toMatchObject({ difficulty: "normal", easeFactor: 2.5, interval: 15, reviewCount: 3 });
    expect(after.dueDate!.getTime()).toBeGreaterThan(before + 14 * DAY_MS);
    expect(await reviewLog(due.entryId)).toEqual(["flashcard"]);
    expect(lastScreen(harness.sent).text).toContain(t("cardsDone", "en", { cards: 1, recalled: 1 }));
  });

  it("C2: with nothing due the deck practises ahead, and Good leaves the schedule and the grade untouched", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const future = new Date(Date.now() + 10 * DAY_MS);
    const ahead = await seed(userId, "Hafen", { easeFactor: 2.3, interval: 12, dueDate: future, reviewCount: 4 });
    const before = await srsOf(ahead.entryId);

    await send(harness, telegramId, "/flashcard");
    expect(lastScreen(harness.sent).text).toContain(t("cardsAheadNote", "en"));
    await rate(harness, telegramId, "good", () => ahead.translationId);

    // The grade too: an early Good is no evidence about the word, and it used to clear a "more often" star.
    expect(await srsOf(ahead.entryId)).toEqual(before);
    expect(await reviewLog(ahead.entryId)).toEqual(["flashcard"]);
  });

  it("C3: Again on an ahead card brings it back tomorrow and re-shows it once at the end, writing nothing then", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const future = new Date(Date.now() + 10 * DAY_MS);
    // Lower ease sorts first among ahead cards, so the order of the deck is known.
    const weak = await seed(userId, "Leuchtturm", { easeFactor: 1.5, interval: 12, dueDate: future, reviewCount: 4 });
    const strong = await seed(userId, "Segel", { easeFactor: 2.5, interval: 12, dueDate: future, reviewCount: 4 });
    const translationIdOf = (entryId: number) => (entryId === weak.entryId ? weak.translationId : strong.translationId);

    await send(harness, telegramId, "/flashcard");
    const startedAt = Date.now();
    expect(await rate(harness, telegramId, "again", translationIdOf)).toBe(weak.entryId);

    const scheduled = await srsOf(weak.entryId);
    expect(scheduled).toMatchObject({ difficulty: "hard", interval: 1 });
    expect(scheduled.dueDate!.getTime() - startedAt).toBeGreaterThan(20 * 60 * 60 * 1000);
    expect(scheduled.dueDate!.getTime() - startedAt).toBeLessThan(28 * 60 * 60 * 1000);

    expect(await rate(harness, telegramId, "good", translationIdOf)).toBe(strong.entryId);
    expect(await rate(harness, telegramId, "good", translationIdOf)).toBe(weak.entryId);

    expect(await srsOf(weak.entryId)).toEqual(scheduled);
    expect(await reviewLog(weak.entryId)).toEqual(["flashcard"]);
    expect(lastScreen(harness.sent).text).toContain(t("cardsDone", "en", { cards: 2, recalled: 1 }));
    expect(await practiceOf(userId)).toEqual({
      ratings: ["again", "good"],
      steps: ["practice.started bot.cards", "practice.finished bot.cards"],
    });
  });

  it("C4: a word saved in two languages appears once in a deck", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const entry = await vocabularyRepository.create(userId, word("Brücke", ["en", "ru"]));
    for (const translation of entry.translations) {
      await vocabularyRepository.updateSrsState(translation.id, {
        easeFactor: 2.5,
        interval: 1,
        dueDate: PAST,
        reviewCount: 1,
      });
    }

    await send(harness, telegramId, "/flashcard");

    expect(await deckEntryIds(telegramId)).toEqual([entry.id]);
  });

  it("C12: a translation stored in the word's own language is neither a card nor an answer on one", async () => {
    // What the notification's just-in-time translation used to write: a German
    // word "translated" into German, due tomorrow, i.e. a card asking the learner
    // to recall the word from itself.
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const entry = await vocabularyRepository.create(userId, word("Rücken", ["en", "de"]));
    for (const translation of entry.translations) {
      await vocabularyRepository.updateSrsState(translation.id, {
        easeFactor: 2.5,
        interval: 1,
        dueDate: PAST,
        reviewCount: 1,
      });
    }
    const real = entry.translations.find((tr) => tr.targetLangId === langId("en"))!;
    const selfLanguage = entry.translations.find((tr) => tr.targetLangId === langId("de"))!;

    await send(harness, telegramId, "/flashcard");

    expect(await deckEntryIds(telegramId)).toEqual([entry.id]);
    await tap(harness, telegramId, "fc:reveal");
    const revealed = lastScreen(harness.sent);
    expect(revealed.buttons).toContain(`fc:rate:good:${real.id}`);
    expect(revealed.buttons).not.toContain(`fc:rate:good:${selfLanguage.id}`);
    // ...and the answer side does not print the word as its own translation.
    expect(revealed.text).toContain("Rücken-en");
    expect(revealed.text).not.toContain("Rücken-de");
  });

  it("C10: a revealed card answers in every saved language, carries a card's own actions, and one rating reschedules every row", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const entry = await vocabularyRepository.create(userId, word("Brücke", ["en", "ru"]));
    const [first, second] = entry.translations;
    if (!first || !second) throw new Error("expected the word to be saved in two languages");
    // Deliberately different SM-2 states: a rating that copied one row's numbers
    // onto the other would land on identical intervals below.
    await vocabularyRepository.updateSrsState(first.id, {
      easeFactor: 2.5,
      interval: 6,
      dueDate: PAST,
      reviewCount: 2,
    });
    await vocabularyRepository.updateSrsState(second.id, {
      easeFactor: 1.9,
      interval: 2,
      dueDate: PAST,
      reviewCount: 5,
    });

    await send(harness, telegramId, "/review");
    await tap(harness, telegramId, "fc:reveal");
    const revealed = lastScreen(harness.sent);

    expect(revealed.text).toContain("Brücke-en");
    expect(revealed.text).toContain("Brücke-ru");
    // The reviewed word offers what a freshly translated one offers, ratings first.
    expect(revealed.buttons.slice(0, 3)).toEqual([
      `fc:rate:again:${first.id}`,
      `fc:rate:good:${first.id}`,
      `fc:rate:easy:${first.id}`,
    ]);
    expect(revealed.buttons).toContain(`tr:more:${CARD_MESSAGE_ID}`);
    // One way out of the dictionary, and it is the deck's: it moves on to the next card.
    expect(revealed.buttons).toContain(`fc:del:${entry.id}`);
    expect(revealed.buttons.some((data) => data.startsWith("tr:save:") || data.startsWith("tr:remove:"))).toBe(false);

    await tap(harness, telegramId, `fc:rate:good:${first.id}`);

    const rows = await vocabularyRepository.findEntrySrsRows(userId, entry.id);
    expect(rows).toEqual([
      expect.objectContaining({ translationId: first.id, srsInterval: 15, srsEaseFactor: 2.5, srsReviewCount: 3 }),
      expect.objectContaining({ translationId: second.id, srsInterval: 4, srsEaseFactor: 1.9, srsReviewCount: 6 }),
    ]);
    for (const row of rows) {
      expect(row.srsDueDate!.getTime()).toBeGreaterThan(Date.now());
    }
    // One word, one review: the log still counts a single card.
    expect(await reviewLog(entry.id)).toEqual(["flashcard"]);
    expect(lastScreen(harness.sent).text).toContain(t("cardsDone", "en", { cards: 1, recalled: 1 }));
  });

  it("C11: opening the action list on a revealed card keeps the ratings under the reader's thumb", async () => {
    // `tr:more` rebuilds the whole keyboard of the message it is tapped on, and
    // that message is the card being rated — a rebuild that forgot the deck's own
    // buttons would strand the reader mid-deck with no way to answer the card.
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const due = await seed(userId, "Anker", { easeFactor: 2.5, interval: 6, dueDate: PAST, reviewCount: 2 });

    await send(harness, telegramId, "/review");
    await tap(harness, telegramId, "fc:reveal");
    await tap(harness, telegramId, `tr:more:${CARD_MESSAGE_ID}`);

    const buttons = lastMarkup(harness.sent);
    expect(buttons.slice(0, 3)).toEqual([
      `fc:rate:again:${due.translationId}`,
      `fc:rate:good:${due.translationId}`,
      `fc:rate:easy:${due.translationId}`,
    ]);
    expect(buttons).toContain(`fc:del:${due.entryId}`);
    expect(buttons).toContain("fc:quit");
    // The action list did open — this is not a keyboard that simply never changed.
    expect(buttons).toContain(`tr:altmeaning:${CARD_MESSAGE_ID}`);

    await tap(harness, telegramId, `fc:rate:good:${due.translationId}`);
    expect(await srsOf(due.entryId)).toMatchObject({ difficulty: "normal", interval: 15 });
  });

  it("C13: a section generated on a revealed card leaves the deck's screen standing", async () => {
    // `tr:etymology` rewrites the TEXT of the message it is tapped on, and that
    // message is the card being rated — a rewrite that dropped the deck's chrome
    // would take the progress line and the question the ratings answer out from
    // under the reader mid-review, leaving four unexplained buttons.
    const harness = createBotHarness({ ai: etymologyAi() });
    const telegramId = uniqueTelegramId();
    // Etymology is a paid aid: a Free tap would be answered with the upgrade screen.
    const userId = await arrangeOnboardedTranslator(telegramId, {
      nativeLang: "ru",
      learningLangs: ["de", "en"],
      plan: "pro",
    });
    const due = await seed(userId, "Anker", { easeFactor: 2.5, interval: 6, dueDate: PAST, reviewCount: 2 });

    await send(harness, telegramId, "/review");
    await tap(harness, telegramId, "fc:reveal");
    await tap(harness, telegramId, `tr:more:${CARD_MESSAGE_ID}`);
    await tap(harness, telegramId, `tr:etymology:${CARD_MESSAGE_ID}`);

    const screen = lastScreen(harness.sent);
    // The section the tap promised did arrive — this is not a card that never changed.
    expect(screen.text).toContain(ETYMOLOGY);
    expect(screen.text).not.toContain(t("flashcardProgress", "en", { current: 1, total: 1 }));
    expect(screen.text.trimEnd().endsWith(t("srsChooseRating", "en"))).toBe(true);
    // A word being reviewed is in the dictionary by definition, so the "saved"
    // confirmation would be noise between the card and the question.
    expect(screen.text).not.toContain(t("savedToDict", "en"));
    expect(screen.buttons.slice(0, 3)).toEqual([
      `fc:rate:again:${due.translationId}`,
      `fc:rate:good:${due.translationId}`,
      `fc:rate:easy:${due.translationId}`,
    ]);

    // And the deck still works from there.
    await tap(harness, telegramId, `fc:rate:good:${due.translationId}`);
    expect(await srsOf(due.entryId)).toMatchObject({ difficulty: "normal", interval: 15 });
  });

  it("C5: /review and a legacy srs:restart open the same deck; a legacy fc:next answers expired", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const due = await seed(userId, "Anker", { easeFactor: 2.5, interval: 1, dueDate: PAST, reviewCount: 1 });

    await send(harness, telegramId, "/review");
    const fromCommand = lastScreen(harness.sent);
    expect(fromCommand.buttons).toEqual(["fc:reveal", "fc:quit", `fc:del:${due.entryId}`]);

    await tap(harness, telegramId, "srs:restart");
    expect(lastScreen(harness.sent)).toEqual(fromCommand);

    await tap(harness, telegramId, "fc:next");
    expect(toasts(harness.sent)).toEqual([expect.stringContaining("Session expired")]);
    expect(harness.sent.filter((call) => call.method === "editMessageText")).toEqual([]);
  });

  it("C7: removing the repeat of a word rated Again ends the deck with both cards counted, and the word leaves the dictionary", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const future = new Date(Date.now() + 10 * DAY_MS);
    const weak = await seed(userId, "Leuchtturm", { easeFactor: 1.5, interval: 12, dueDate: future, reviewCount: 4 });
    const strong = await seed(userId, "Segel", { easeFactor: 2.5, interval: 12, dueDate: future, reviewCount: 4 });
    const translationIdOf = (entryId: number) => (entryId === weak.entryId ? weak.translationId : strong.translationId);

    await send(harness, telegramId, "/flashcard");
    expect(await rate(harness, telegramId, "again", translationIdOf)).toBe(weak.entryId);
    expect(await rate(harness, telegramId, "good", translationIdOf)).toBe(strong.entryId);

    // The repeat of a practice-ahead card is not ahead any more: its schedule was just set.
    const retryFront = lastScreen(harness.sent);
    expect(retryFront.text).toContain(t("flashcardProgress", "en", { current: 3, total: 3 }));
    expect(retryFront.text).not.toContain(t("cardsAheadNote", "en"));
    expect(shownEntryId(retryFront.buttons)).toBe(weak.entryId);

    await tap(harness, telegramId, `fc:del:${weak.entryId}`);

    expect(lastScreen(harness.sent).text).toContain(t("cardsDone", "en", { cards: 2, recalled: 1 }));
    const [row] = await getDb().$client<Array<{ is_active: boolean }>>`
      select is_active from vocabulary_entries where id = ${weak.entryId}
    `;
    expect(row?.is_active).toBe(false);
  });

  it("C8: Hard on a practice-ahead card halves its interval from today and keeps its review count", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const future = new Date(Date.now() + 10 * DAY_MS);
    const ahead = await seed(userId, "Hafen", { easeFactor: 2.5, interval: 12, dueDate: future, reviewCount: 4 });

    await send(harness, telegramId, "/flashcard");
    const ratedAt = Date.now();
    await rate(harness, telegramId, "hard", () => ahead.translationId);

    const after = await srsOf(ahead.entryId);
    expect(after).toMatchObject({ difficulty: "hard", easeFactor: 2.35, interval: 6, reviewCount: 4 });
    // A wall-clock window rather than an instant: the rating's own clock and a DST shift both fit inside it.
    expect(Math.abs(after.dueDate!.getTime() - (ratedAt + 6 * DAY_MS))).toBeLessThan(2 * 60 * 60 * 1000);
  });

  it("C9: a second Again queued behind the first answers expired instead of rating the repeat", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const due = await seed(userId, "Anker", { easeFactor: 2.5, interval: 6, dueDate: PAST, reviewCount: 2 });

    await send(harness, telegramId, "/flashcard");
    await tap(harness, telegramId, "fc:reveal");
    await tap(harness, telegramId, `fc:rate:again:${due.translationId}`);
    const scheduled = await srsOf(due.entryId);
    // The double tap: same button, same translation id, before the repeat was revealed.
    await harness.dispatch(
      callbackQueryUpdate({
        chatId: telegramId,
        fromId: telegramId,
        messageId: CARD_MESSAGE_ID,
        data: `fc:rate:again:${due.translationId}`,
      }),
    );

    const screen = lastScreen(harness.sent);
    expect(screen.buttons).toContain("fc:reveal");
    expect(screen.text).not.toContain(t("cardsDone", "en", { cards: 1, recalled: 0 }));
    expect(toasts(harness.sent)).toEqual(["", expect.stringContaining("Session expired")]);
    expect(await srsOf(due.entryId)).toEqual(scheduled);
    expect(await reviewLog(due.entryId)).toEqual(["flashcard"]);
  });

  it("C6: a rating left on a card the deck moved past changes nothing", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const first = await seed(userId, "Anker", { easeFactor: 2.5, interval: 6, dueDate: PAST, reviewCount: 2 });
    const second = await seed(userId, "Hafen", {
      easeFactor: 2.5,
      interval: 6,
      dueDate: new Date(PAST.getTime() + DAY_MS),
      reviewCount: 2,
    });

    await send(harness, telegramId, "/flashcard");
    await rate(harness, telegramId, "good", () => first.translationId);
    const firstAfter = await srsOf(first.entryId);
    const secondBefore = await srsOf(second.entryId);

    await tap(harness, telegramId, `fc:rate:again:${first.translationId}`);

    expect(toasts(harness.sent)).toEqual([expect.stringContaining("Session expired")]);
    expect(await srsOf(first.entryId)).toEqual(firstAfter);
    expect(await srsOf(second.entryId)).toEqual(secondBefore);
    expect(await reviewLog(first.entryId)).toEqual(["flashcard"]);
  });

  // @business Studying shows its result: the finish screen names the words that climbed a stage.
  it("C10: a word saved today and a word recalled again both move up, and the finish screen says so", async () => {
    const harness = createBotHarness();
    const { telegramId, userId } = await arrangeLearner();
    const fresh = await vocabularyRepository.create(userId, word("Wolke"));
    const learning = await seed(userId, "Regen", { easeFactor: 2.5, interval: 1, dueDate: PAST, reviewCount: 1 });
    const translationIdOf = (entryId: number) =>
      entryId === learning.entryId ? learning.translationId : fresh.translations[0]!.id;

    await send(harness, telegramId, "/flashcard");
    await rate(harness, telegramId, "good", translationIdOf);
    await rate(harness, telegramId, "good", translationIdOf);

    // Saved today is no reason to call its first recall "practice ahead": it is scheduled.
    expect(await srsOf(fresh.id)).toMatchObject({ interval: 1, reviewCount: 1 });
    expect(await srsOf(learning.entryId)).toMatchObject({ interval: 6, reviewCount: 2 });
    const list = [t("cardsStageLearning", "en", { count: 1 }), t("cardsStageKnown", "en", { count: 1 })].join(" · ");
    expect(lastScreen(harness.sent).text).toContain(t("cardsStageUps", "en", { list }));
  });
});
