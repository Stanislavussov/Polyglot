import type { LearningMistakeRepository } from "../../ports/learning-mistake.repository.js";
import type { SummarySpan } from "../../ports/learning-path.repository.js";
import { learningDays } from "../momentum/progress-goals.js";
import { type AdviceFacts, summarySince } from "./advice.js";
import type { LearningPathDeps, PathPlan } from "./learning-path.service.js";

const MISTAKES_READ = 30;
const MISTAKES_TOLD = 10;

type AdviceDeps = Pick<LearningPathDeps, "progressRepository" | "vocabularyRepository" | "learningPathRepository"> & {
  learningMistakeRepository: Pick<LearningMistakeRepository, "list">;
};

interface AdvisedLearner {
  lang: string;
  interfaceLang: string;
  timezone: string;
  topics: readonly string[];
}

/** What the last week or month looked like: days of study in any language; words, as the plan counts them, and mistakes in this one. */
export async function adviceFacts(
  deps: AdviceDeps,
  userId: number,
  span: SummarySpan,
  plan: PathPlan,
  { lang, interfaceLang, timezone, topics }: AdvisedLearner,
  now: Date,
): Promise<AdviceFacts> {
  const start = summarySince(span, plan.plannedAt, now);
  const [states, events, words, mistakes] = await Promise.all([
    deps.learningPathRepository.list(userId),
    deps.progressRepository.listActivityEvents(userId, start, now),
    deps.vocabularyRepository.countForDay(userId, now, { start, end: now }, lang),
    deps.learningMistakeRepository.list(userId, { source: null, resolved: false, limit: MISTAKES_READ, offset: 0 }),
  ]);
  const skills = plan.stages.flatMap((stage) => stage.skills);
  const state = states.find((item) => item.lang === lang);
  const known = (span === "week" ? state?.advice : state?.month)?.steps ?? [];
  return {
    span,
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
    practised: skills.filter(({ id, done }) => done && !known.includes(id)),
    open: skills.filter(({ done }) => !done),
    mistakes: mistakes.filter((mistake) => mistake.lang === lang && mistake.createdAt >= start).slice(0, MISTAKES_TOLD),
  };
}
