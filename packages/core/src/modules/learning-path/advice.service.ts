import type { LearningMistakeRepository } from "../../ports/learning-mistake.repository.js";
import { learningDays } from "../momentum/progress-goals.js";
import { ADVICE_WINDOW_MS, type AdviceFacts } from "./advice.js";
import type { LearningPathDeps, PathPlan } from "./learning-path.service.js";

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

/** What the last two weeks looked like: words and days over all languages, as the plan counts them; mistakes in this one. */
export async function adviceFacts(
  deps: AdviceDeps,
  userId: number,
  plan: PathPlan,
  { lang, interfaceLang, timezone, topics }: AdvisedLearner,
  now: Date,
): Promise<AdviceFacts> {
  const start = new Date(now.getTime() - ADVICE_WINDOW_MS);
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
    activeDays: learningDays(events, timezone),
    learnt: words.learnt,
    repeated: words.repeated,
    unlearnt: words.unlearnt,
    done: skills.filter(({ done }) => done),
    open: skills.filter(({ done }) => !done),
    mistakes: mistakes.filter((mistake) => mistake.lang === lang).slice(0, MISTAKES_TOLD),
  };
}
