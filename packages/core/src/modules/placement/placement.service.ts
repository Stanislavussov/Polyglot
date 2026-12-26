import type { PlacementRepository, PlacementResult } from "../../ports/placement.repository.js";
import type { AudienceGroup } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/index.js";
import { t } from "../i18n/index.js";
import type { SupportedLang } from "../i18n/types.js";
import { type PlacementLean, type PlacementRange, placementLean, playPlacement, rangeAbove } from "./placement.js";
import { PLACEMENT_LANGUAGES, type PlacementLevel, type PlacementQuestion } from "./questions.js";

/** Sent instead of answers by a learner who only begins: no test, the very first level. */
export const PLACEMENT_BEGINNER = "new";

/** Kept instead of answers when the learner named their level in the plan's settings. */
export const PLACEMENT_OWN = "own";

const isTest = ({ answers }: Pick<PlacementResult, "answers">): boolean =>
  answers !== PLACEMENT_BEGINNER && answers !== PLACEMENT_OWN;

const RETAKE_MS = 30 * 24 * 60 * 60 * 1000;

interface Learner {
  id: number;
  audienceGroup: AudienceGroup;
}

export type PlacementStep =
  | { status: "ask"; questions: PlacementQuestion[] }
  | { status: "done"; range: PlacementRange; lean: PlacementLean | null }
  | { status: "wait"; until: Date };

export const hasPlacementTest = (lang: string): boolean => PLACEMENT_LANGUAGES.includes(lang);

/** Where the learner stands in one language, from all their results (the oldest first): the level, and the last real test. */
export function placementOf(
  results: readonly PlacementResult[],
  lang: string,
): { last: PlacementResult | undefined; test: PlacementResult | undefined } {
  const mine = results.filter((result) => result.lang === lang);
  return { last: mine.at(-1), test: mine.filter(isTest).at(-1) };
}

/**
 * When the test opens again, or null when it is open. The questions are the same every time, so a month has to pass; not
 * for a tester, who takes it to read the questions, nor for someone who never took it. `test`: the last one really taken,
 * or naming another level in the settings would open it at once.
 */
export function placementOpensAt(
  test: Pick<PlacementResult, "takenAt"> | undefined,
  { audienceGroup }: Pick<Learner, "audienceGroup">,
  now: Date,
): Date | null {
  if (!test || isUnlimitedRole(audienceGroup)) return null;
  const until = new Date(test.takenAt.getTime() + RETAKE_MS);
  return until > now ? until : null;
}

/** One step of the test on any channel; the result is stored with the last answer. Null: answers that fit no test. */
export async function takePlacement(
  repo: PlacementRepository,
  input: { learner: Learner; lang: string; answers: string; now: Date },
): Promise<PlacementStep | null> {
  const { learner, lang, answers, now } = input;
  if (!hasPlacementTest(lang)) return null;
  const { last, test } = placementOf(await repo.all(learner.id), lang);
  // The last answer sent twice: the same result, not a second test and not "come back in a month".
  if (last?.answers === answers && now.getTime() - last.takenAt.getTime() < RETAKE_MS) {
    return { status: "done", range: { from: last.from, to: last.to }, lean: placementLean(last) };
  }
  const until = placementOpensAt(test, learner, now);
  if (until) return { status: "wait", until };

  const play =
    answers === PLACEMENT_BEGINNER
      ? { status: "done" as const, range: { from: null, to: "A1" as const }, missed: [] }
      : playPlacement(lang, answers);
  if (play?.status !== "done") return play;
  await repo.add({ userId: learner.id, lang, ...play.range, answers, missed: play.missed });
  return { status: "done", range: play.range, lean: placementLean({ answers, missed: play.missed }) };
}

/**
 * The level by the learner's own word, `from` null being the very start: any day, whatever the test said. The same level
 * again changes nothing, for a new result begins the plan anew. False: no such language here.
 */
export async function nameOwnLevel(
  repo: PlacementRepository,
  { userId, lang, from }: { userId: number; lang: string; from: PlacementLevel | null },
): Promise<boolean> {
  if (!hasPlacementTest(lang)) return false;
  const { last } = placementOf(await repo.all(userId), lang);
  if (!last || last.from !== from) {
    await repo.add({ userId, lang, ...rangeAbove(from), answers: PLACEMENT_OWN, missed: [] });
  }
  return true;
}

/** The level whose grammar to learn now: the next one, or the one reached when the words are ahead of the grammar. */
export function grammarLevel(result: PlacementResult | undefined): PlacementLevel | null {
  if (!result) return null;
  return placementLean(result) === "words" ? (result.from ?? result.to) : (result.to ?? result.from);
}

const LEAN_TEXT = { words: "placementWordsAhead", grammar: "placementGrammarAhead", even: "placementEven" } as const;

/** The result in words. No points and no count of right answers: the owner's rule for the whole Path. */
export function placementSummary(
  { from, to }: PlacementRange,
  lang: SupportedLang,
  lean: PlacementLean | null = null,
): { title: string; text: string } {
  if (!from) return { title: t("placementStart", lang), text: t("placementTextStart", lang) };
  const title = to ? t("placementBetween", lang, { from, to }) : t("placementTop", lang);
  const text = t(`placementText${from}`, lang);
  return { title, text: lean ? `${text} ${t(LEAN_TEXT[lean], lang)}` : text };
}
