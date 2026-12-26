import { t } from "./i18n";
import { languageName } from "./settings-store";
import type { FeedView } from "./use-feed-game";

/** What the monster says to an answer; nothing while it waits for one. */
export function feedMessage(view: FeedView | null, streak: number): string {
  if (!view || view.tone === "play") return "";
  if (view.tone === "fed") return streak > 1 ? t("web.feed.fedStreak", { count: streak }) : t("web.feed.fed");
  const { byEar: heard, lang, options, right } = view.item;
  const answer = options[right]?.text ?? view.item.answer;
  const given = view.choice === null ? undefined : options[view.choice];
  if (!given) return t("web.feed.late", { answer });
  // The word that was heard stands above with its meaning.
  if (heard) return t("web.feed.ear.wrong", { given: given.text, word: given.meaning });
  return given.lang === lang
    ? t("web.feed.wrong", { meaning: given.meaning, answer })
    : t("web.feed.wrongLang", { language: languageName(given.lang), answer });
}

/** A long order takes smaller type, so it stays within two lines and the stage keeps its height. */
export function clueSize(clue: string): string {
  const letters = Array.from(clue).length;
  if (letters <= 20) return "text-2xl";
  return letters <= 32 ? "text-xl" : "text-base";
}
