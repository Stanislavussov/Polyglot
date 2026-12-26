import { fullPhrase, type RunPhrase } from "@polyglot/core/run-phrases";
import type { PlayedPhrase } from "../use-game-phrases";

/** A phrase of the run as the list after it shows it, with its meaning in the learner's language when there is one. */
export function shownPhrase(phrase: RunPhrase, lang: string): PlayedPhrase {
  const text = phrase.hints[lang];
  return {
    id: phrase.id,
    text: fullPhrase(phrase),
    ...(text ? { meaning: { lang, text } } : {}),
    savable: Boolean(text),
  };
}
