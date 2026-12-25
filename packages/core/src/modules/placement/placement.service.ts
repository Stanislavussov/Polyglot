import type { PlacementRepository, PlacementResult } from "../../ports/placement.repository.js";
import type { AudienceGroup } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/index.js";
import { t } from "../i18n/index.js";
import type { SupportedLang } from "../i18n/types.js";
import { type PlacementRange, playPlacement } from "./placement.js";
import { PLACEMENT_LANGUAGES, type PlacementQuestion } from "./questions.js";

/** Sent instead of answers by a learner who only begins: no test, the very first level. */
export const PLACEMENT_BEGINNER = "new";

const RETAKE_MS = 30 * 24 * 60 * 60 * 1000;

interface Learner {
  id: number;
  audienceGroup: AudienceGroup;
}

export type PlacementStep =
  | { status: "ask"; questions: PlacementQuestion[] }
  | { status: "done"; range: PlacementRange }
  | { status: "wait"; until: Date };

export const hasPlacementTest = (lang: string): boolean => PLACEMENT_LANGUAGES.includes(lang);

/**
 * When the test opens again, or null when it is open. The questions are the same every time, so a month has to pass; not
 * for a tester, who takes it to read the questions, nor for someone who never took it and only said "I am starting".
 */
export function placementOpensAt(
  last: Pick<PlacementResult, "answers" | "takenAt"> | undefined,
  { audienceGroup }: Pick<Learner, "audienceGroup">,
  now: Date,
): Date | null {
  if (!last || last.answers === PLACEMENT_BEGINNER || isUnlimitedRole(audienceGroup)) return null;
  const until = new Date(last.takenAt.getTime() + RETAKE_MS);
  return until > now ? until : null;
}

/** One step of the test on any channel; the result is stored with the last answer. Null: answers that fit no test. */
export async function takePlacement(
  repo: PlacementRepository,
  input: { learner: Learner; lang: string; answers: string; now: Date },
): Promise<PlacementStep | null> {
  const { learner, lang, answers, now } = input;
  if (!hasPlacementTest(lang)) return null;
  const last = (await repo.latest(learner.id)).find((result) => result.lang === lang);
  // The last answer sent twice: the same result, not a second test and not "come back in a month".
  if (last?.answers === answers && now.getTime() - last.takenAt.getTime() < RETAKE_MS) {
    return { status: "done", range: { from: last.from, to: last.to } };
  }
  const until = placementOpensAt(last, learner, now);
  if (until) return { status: "wait", until };

  const play =
    answers === PLACEMENT_BEGINNER
      ? { status: "done" as const, range: { from: null, to: "A1" as const }, missed: [] }
      : playPlacement(lang, answers);
  if (play?.status !== "done") return play;
  await repo.add({ userId: learner.id, lang, ...play.range, answers, missed: play.missed });
  return { status: "done", range: play.range };
}

/** The result in words. No points and no count of right answers: the owner's rule for the whole Path. */
export function placementSummary({ from, to }: PlacementRange, lang: SupportedLang): { title: string; text: string } {
  if (!from) return { title: t("placementStart", lang), text: t("placementTextStart", lang) };
  const title = to ? t("placementBetween", lang, { from, to }) : t("placementTop", lang);
  return { title, text: t(`placementText${from}`, lang) };
}
