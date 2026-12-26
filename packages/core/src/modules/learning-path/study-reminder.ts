import { topicOfDay, topicsInUse } from "../learning-topics/learning-topics.js";
import { localDayKey } from "../momentum/momentum.math.js";
import type { PathTask } from "./learning-path.js";
import { type LearningPathDeps, learningPlans } from "./learning-path.service.js";

/** What is left of the day for somebody who learns by the Path. */
export interface StudyReminder {
  tasks: PathTask["id"][];
  /** An id of ours or the learner's own words. */
  topic: string | null;
}

/**
 * Null for whoever studies freely, has never set out on a plan, or has done the day in any of their languages: a reminder
 * after the work is done only annoys. Of several plans it is the one used last.
 */
export async function studyReminder(
  deps: LearningPathDeps,
  userId: number,
  timezone: string,
  now: Date,
): Promise<StudyReminder | null> {
  const [settings, states] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.learningPathRepository.list(userId),
  ]);
  if (!settings || settings.learnsByPath === false) return null;
  if (!settings.learnsByPath && states.length === 0) return null;

  const plans = await learningPlans(deps, userId, timezone, now);
  const lastUsed = (lang: string) => states.find((state) => state.lang === lang)?.startedOn ?? "";
  const left = (settings.learningLangs ?? [])
    .flatMap((lang) => {
      const plan = plans.get(lang);
      return plan ? [{ lang, tasks: plan.tasks.flatMap(({ id, done }) => (done ? [] : [id])) }] : [];
    })
    .sort((a, b) => lastUsed(b.lang).localeCompare(lastUsed(a.lang)));
  const [first] = left;
  if (!first || left.some(({ tasks }) => tasks.length === 0)) return null;
  return { tasks: first.tasks, topic: topicOfDay(topicsInUse(settings), localDayKey(timezone, now)) };
}
