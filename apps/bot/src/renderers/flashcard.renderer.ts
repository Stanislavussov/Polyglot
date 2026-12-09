/**
 * Cards renderer — one translation row per card, as HTML + inline keyboards.
 */

import type {
  CardFrontFields,
  CardsDeckCard,
  I18nKey,
  LanguageOrderContext,
  SrsRating,
  SupportedLang,
  VocabularyEntryWithTranslations,
  WordStage,
} from "@polyglot/core";
import { t, WORD_STAGES } from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import type { InlineKeyboardButton } from "grammy/types";
import { PROGRESS_FLASHCARD_DONE_CALLBACK } from "../momentum/progress.command.js";
import { esc } from "./card-sections.js";
import { renderDictionaryEntry } from "./dictionary.renderer.js";
import { MISTAKES_PRACTICE_CALLBACK } from "./mistake.renderer.js";
import { renderCardFront, renderWordCard } from "./word-card.js";

// "Card 1 of 1" tells a reader of a single-card deck nothing, so it is dropped.
function progressLines(current: number, total: number, lang: SupportedLang): string[] {
  return total > 1 ? [esc(t("flashcardProgress", lang, { current, total }))] : [];
}

/** Deck chrome above the card body, separated from it by a blank line when there is any. */
function withChrome(chrome: string[], body: string[]): string {
  return (chrome.length > 0 ? [...chrome, "", ...body] : body).join("\n");
}

/** The word plus what the user's card settings allow — see `renderCardFront` for why nothing else may appear. */
export function renderFlashCardFront(
  card: CardsDeckCard,
  sourceLangCode: string,
  current: number,
  total: number,
  lang: SupportedLang,
  fields: CardFrontFields,
): string {
  const front = renderCardFront(
    { original: card.original, emoji: card.emoji, sourceLang: sourceLangCode, sourceUsage: card.sourceUsage },
    fields,
  );
  const chrome = progressLines(current, total, lang);
  if (card.ahead) chrome.push(esc(t("cardsAheadNote", lang)));
  return withChrome(chrome, [front]);
}

/**
 * The deck's chrome around a revealed card's body: where the reader is in the
 * deck, and the question the rating buttons answer.
 *
 * Exported because a revealed card can be rewritten by an ordinary `tr:*` action
 * (`buildCardView`), and that rewrite has to put the reader back on the same
 * screen rather than assemble a lookalike of these lines.
 */
export function renderFlashCardBackScreen(body: string, current: number, total: number, lang: SupportedLang): string {
  return withChrome(progressLines(current, total, lang), [body, "", esc(t("srsChooseRating", lang))]);
}

/**
 * The answer: the saved word exactly as the dictionary shows it — every stored
 * language, the reader's own promoted under the headword.
 *
 * It *is* the dictionary card, by construction rather than by resemblance: the
 * deck used to project one translation row into a card of its own, so a word
 * saved in three languages answered in one of them and looked like a different
 * word on every surface it came back on.
 */
export function renderFlashCardBack(
  entry: VocabularyEntryWithTranslations,
  langResolver: (id: number) => string | undefined,
  current: number,
  total: number,
  lang: SupportedLang,
  order: LanguageOrderContext,
): string {
  return renderFlashCardBackScreen(renderDictionaryEntry(entry, langResolver, lang, order), current, total, lang);
}

/**
 * The deck card's own row alone — the entry is gone from the dictionary, or was
 * never this reader's. The rating buttons still have to work, so the card answers
 * from what the session holds instead of leaving a revealed card blank.
 */
export function renderFlashCardBackFromCard(
  card: CardsDeckCard,
  sourceLangCode: string,
  targetLangCode: string,
  current: number,
  total: number,
  lang: SupportedLang,
): string {
  const back = renderWordCard(
    {
      original: card.original,
      emoji: card.emoji,
      sourceLang: sourceLangCode,
      nativeMeaning: card.nativeMeaning,
      sourceUsage: card.sourceUsage,
      langs: [
        {
          code: targetLangCode,
          text: card.text,
          synonyms: card.details?.synonyms,
          examples: card.details?.examples,
          usageNote: card.usageNote,
          connotationWarning: card.connotationWarning,
        },
      ],
      answerLang: targetLangCode,
    },
    lang,
  );
  return renderFlashCardBackScreen(back, current, total, lang);
}

const STAGE_UP_KEY: Record<Exclude<WordStage, "new">, I18nKey> = {
  learning: "cardsStageLearning",
  known: "cardsStageKnown",
  mature: "cardsStageMature",
};

export function renderFlashCardDone(
  lang: SupportedLang,
  counts: { cards: number; recalled: number; stageUps?: Partial<Record<WordStage, number>> },
): string {
  const done = t("cardsDone", lang, { cards: counts.cards, recalled: counts.recalled });
  const list = WORD_STAGES.flatMap((stage) => {
    const count = counts.stageUps?.[stage] ?? 0;
    return stage === "new" || count === 0 ? [] : [t(STAGE_UP_KEY[stage], lang, { count })];
  });
  return list.length === 0 ? done : `${done}\n${t("cardsStageUps", lang, { list: list.join(" · ") })}`;
}

/**
 * Three ratings, not SM-2's four: four buttons took two rows under the card.
 * 😅 rates `again`, not `hard`, so a forgotten word still comes back this
 * session and restarts at one day. Old messages still send `fc:rate:hard`.
 */
const RATING_BUTTONS: ReadonlyArray<{ rating: SrsRating; labelKey: I18nKey }> = [
  { rating: "again", labelKey: "notifFbHard" },
  { rating: "good", labelKey: "notifFbNormal" },
  { rating: "easy", labelKey: "notifFbEasy" },
];

/** The translation id rides in the data so a button left on an older card cannot rate the card now on screen. */
function appendRatingRow(kb: InlineKeyboard, lang: SupportedLang, translationId: number): InlineKeyboard {
  for (const { rating, labelKey } of RATING_BUTTONS) {
    kb.text(t(labelKey, lang), `fc:rate:${rating}:${translationId}`);
  }
  return kb.row();
}

function deleteCallback(entryId: number): string {
  return `fc:del:${entryId}`;
}

/** Own row: it is about the word just removed, not the card it sits under. */
function appendUndoRow(kb: InlineKeyboard, lang: SupportedLang, undoEntryId: number | undefined): InlineKeyboard {
  return undoEntryId === undefined ? kb : kb.row().text(t("undoRemoveWord", lang), `fc:undo:${undoEntryId}`);
}

export function buildFlashCardFrontKeyboard(
  lang: SupportedLang,
  entryId: number,
  undoEntryId?: number,
): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text(t("flashcardReveal", lang), "fc:reveal")
    .text(t("flashcardQuitBtn", lang), "fc:quit")
    .row()
    .text(t("notifFbDelete", lang), deleteCallback(entryId));
  return appendUndoRow(kb, lang, undoEntryId);
}

/**
 * `cardActions` are the ordinary card's buttons (`card-keyboard.ts`), shown under
 * the ratings: a reviewed word offers what a freshly translated one offers. The
 * ratings stay first — they answer the question the card just asked.
 */
export function buildFlashCardBackKeyboard(
  lang: SupportedLang,
  card: Pick<CardsDeckCard, "translationId" | "entryId">,
  cardActions: InlineKeyboardButton[][] = [],
): InlineKeyboard {
  const kb = new InlineKeyboard();
  appendRatingRow(kb, lang, card.translationId);
  for (const row of cardActions) {
    kb.add(...row).row();
  }
  return kb
    .text(t("notifFbDelete", lang), deleteCallback(card.entryId))
    .row()
    .text(t("flashcardQuitBtn", lang), "fc:quit");
}

/** The 📈 screen renders nothing while the kill switch is off, so the switch gates the button too — not just the handler. */
export function buildFlashCardDoneKeyboard(
  lang: SupportedLang,
  options: { showProgress: boolean; undoEntryId?: number; mistakesDue?: number },
): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text(t("flashcardNewDeckBtn", lang), "fc:restart")
    .text(t("flashcardClose", lang), "fc:close");
  // Own row: a third button beside these two makes Telegram squeeze all three
  // captions to unreadable width (Task 81 §6, Slice 2).
  if (options.showProgress) kb.row().text(t("progressButton", lang), PROGRESS_FLASHCARD_DONE_CALLBACK);
  // Mistakes are reviewed on their own schedule but belong to the same daily habit (Task 90).
  if (options.mistakesDue) {
    kb.row().text(`🩹 ${t("learnBtnMistakes", lang)} (${options.mistakesDue})`, MISTAKES_PRACTICE_CALLBACK);
  }
  return appendUndoRow(kb, lang, options.undoEntryId);
}
