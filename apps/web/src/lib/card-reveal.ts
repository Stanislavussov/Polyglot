import type { TranslateResult } from "./types";

/** Whether a streaming card already shows some of the translation, not just the word and its header. */
export function showsTranslation(card: Pick<TranslateResult, "translations" | "nativeMeaning">): boolean {
  return card.translations.some((translation) => translation.text.trim() !== "") || Boolean(card.nativeMeaning?.trim());
}
