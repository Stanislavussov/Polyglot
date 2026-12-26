import type { LearningMistakeRepository } from "../../ports/learning-mistake.repository.js";
import { learningDays } from "../momentum/progress-goals.js";
import { type AdviceFacts, adviceSince } from "./advice.js";
import type { LearningPathDeps, PathPlan } from "./learning-path.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MISTAKES_READ = 30;
const MISTAKES_TOLD = 10;

type AdviceDeps = Pick<LearningPathDeps, "progressRepository" | "vocabularyRepository"> & {
  learningMistakeRepository: Pick<LearningMistakeRepository, "list">;
};

interface AdvisedLearner {
  lang: string;
  interfaceLang: string;
  timezone: string;
  topics: readonly string[];
}

/** What the last two weeks looked like, or the time since the plan was made: words and days over all languages, as the plan counts them; mistakes in this one. */
export async function adviceFacts(
  deps: AdviceDeps,
  userId: number,
  plan: PathPlan,
  { lang, interfaceLang, timezone, topics }: AdvisedLearner,
  now: Date,
): Promise<AdviceFacts> {
  const start = adviceSince(plan.plannedAt, now);
  const [events, words, mistakes] = await Promise.all([
    deps.progressRepository.listActivityEvents(userId, start, now),
    deps.vocabularyRepository.countForDay(userId, now, { start, end: now }),
    deps.learningMistakeRepository.list(userId, { source: null, resolved: false, limit: MISTAKES_READ, offset: 0 }),
  ]);
  const skills = plan.stages.flatMap((stage) => stage.skills);
  return {
    lang,
    interfaceLang,
    level: plan.level,
    goal: plan.goal,
    minutes: plan.minutes,
    topics,
    days: Math.round((now.getTime() - start.getTime()) / DAY_MS),
    activeDays: learningDays(events, timezone),
    learnt: words.learnt,
    repeated: words.repeated,
    unlearnt: words.unlearnt,
    done: skills.filter(({ done }) => done),
    open: skills.filter(({ done }) => !done),
    mistakes: mistakes.filter((mistake) => mistake.lang === lang).slice(0, MISTAKES_TOLD),
  };
}
