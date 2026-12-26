import type { FeedView } from "./feed-game";
import type { Language } from "./language";
import type { SettingsScreen } from "./settings";

/** What the monster says to an answer; nothing while it waits for one. */
export function feedMessage(
  { language: { t }, settings }: { language: Pick<Language, "t">; settings: Pick<SettingsScreen, "languageName"> },
  view: FeedView | null,
  streak: number,
): string {
  if (!view || view.tone === "play") return "";
  if (view.tone === "fed") return streak > 1 ? t("web.feed.fedStreak", { count: streak }) : t("web.feed.fed");
  const { byEar: isHeard, lang, options, right } = view.item;
  const answer = options[right]?.text ?? view.item.answer;
  const given = view.choice === null ? undefined : options[view.choice];
  if (!given) return t("web.feed.late", { answer });
  // The word that was heard stands above with its meaning.
  if (isHeard) return t("web.feed.ear.wrong", { given: given.text, word: given.meaning });
  return given.lang === lang
    ? t("web.feed.wrong", { meaning: given.meaning, answer })
    : t("web.feed.wrongLang", { language: settings.languageName(given.lang), answer });
}
