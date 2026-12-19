import type { TranslateResult } from "./types";

/** Whether a streaming card already shows some of the translation, not just the word and its header. */
export function showsTranslation(card: Pick<TranslateResult, "translations" | "nativeMeaning">): boolean {
  return card.translations.some((translation) => translation.text.trim() !== "") || Boolean(card.nativeMeaning?.trim());
}

/**
 * What a card shows mid-request: the word already on screen stays, marked stale, until the new card has some of its
 * translation, then the new card takes its place whole. Swapping to placeholders at once folded the card shut and
 * grew it back a second later, a flash on every second search.
 */
export function cardOnScreen<T extends Pick<TranslateResult, "translations" | "nativeMeaning">>(
  previous: T | null,
  partial: T | null,
): { card: T | null; stale: boolean } {
  if (partial && showsTranslation(partial)) return { card: partial, stale: false };
  if (previous) return { card: previous, stale: true };
  return { card: partial, stale: false };
}

const filled = (text: string | null | undefined): number => (text?.trim() ? 1 : 0);

/** How many pieces of a streaming card have settled; a new one landing is worth a tick, a repeat of the same card is not. */
export function cardPieces(
  card: Pick<TranslateResult, "translations" | "nativeMeaning" | "sourceUsage" | "correction">,
): number {
  const targets = card.translations.reduce(
    (sum, target) =>
      sum +
      filled(target.text) +
      filled(target.usageNote) +
      target.examples.length +
      target.alternatives.length +
      target.synonyms.length,
    0,
  );
  const usage = card.sourceUsage ? filled(card.sourceUsage.explanation) + card.sourceUsage.examples.length : 0;
  return targets + usage + filled(card.nativeMeaning) + (card.correction ? 1 : 0);
}

// web-api's input analyzer answers with a sentence past this many words (`maxPhraseTokens`).
const PHRASE_WORDS = 6;

/**
 * Whether a text just sent will come back as a sentence card, which has no Save and no note about a word: the card's
 * shape before the first part of the answer settles it. Only a guess for the first second — the answer decides.
 */
export function looksLikeSentence(text: string): boolean {
  const trimmed = text.trim();
  return trimmed !== "" && trimmed.split(/\s+/).length > PHRASE_WORDS;
}
