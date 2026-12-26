import type { LearningMistakeRepository } from "../../ports/learning-mistake.repository.js";
import type { LearningPathRepository } from "../../ports/learning-path.repository.js";
import type { PlacementRepository } from "../../ports/placement.repository.js";
import type { ProductEventRepository } from "../../ports/product-event.repository.js";
import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { type CefrLevel, goalLevelOf } from "../../shared/cefr.js";
import { localDayBounds, localDayKey } from "../momentum/momentum.math.js";
import type { PlacementRange } from "../placement/placement.js";
import { type FreshWordsDeps, freshWords } from "./fresh-words.js";
import {
  DEFAULT_PATH_MINUTES,
  dayTasks,
  hasBacklog,
  nextLevel,
  PATH_MINUTES,
  type PathMinutes,
  type PathPractice,
  type PathStep,
  type PathTask,
  pathArrival,
  pathGoal,
  pathSteps,
  practiceToday,
} from "./learning-path.js";

export interface LearningPathDeps extends FreshWordsDeps {
  placementRepository: Pick<PlacementRepository, "latest">;
  learningPathRepository: LearningPathRepository;
  progressRepository: Pick<ProgressRepository, "listActivityEvents">;
  vocabularyRepository: Pick<VocabularyRepository, "countDueForSrs" | "countAddedBetween" | "findAddedForSrs">;
  userRepository: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
  learningMistakeRepository: Pick<LearningMistakeRepository, "countDue">;
  productEventRepository: Pick<ProductEventRepository, "lastPractised">;
}

export interface PathPlan {
  goal: CefrLevel;
  minutes: PathMinutes;
  /** For every pace, so a learner sees what another one would change. */
  arrivals: { minutes: PathMinutes; at: Date }[];
  /** Set out on today and not put away: on any device the site leads through what is left. */
  started: boolean;
  tasks: PathTask[];
  /** Fewer new words than the pace asks for: too many saved ones wait to be repeated. */
  eased: boolean;
  /** The ways to practise today, the best first. */
  practice: PathPractice[];
  level: CefrLevel;
  steps: (PathStep & { done: boolean })[];
}

const isPace = (minutes: number): minutes is PathMinutes => (PATH_MINUTES as readonly number[]).includes(minutes);

/** The plan for each language whose level is known. Words and cards are counted over all languages, as reviewing is. */
export async function learningPlans(
  deps: LearningPathDeps,
  userId: number,
  timezone: string,
  now: Date,
): Promise<Map<string, PathPlan>> {
  const results = await deps.placementRepository.latest(userId);
  if (results.length === 0) return new Map();
  const { start, end } = localDayBounds(timezone, now);
  const [settings, states, levels, events, due, saved, dueMistakes, practised] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.learningPathRepository.list(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.progressRepository.listActivityEvents(userId, start, end),
    deps.vocabularyRepository.countDueForSrs(userId, now),
    // From the dictionary itself: the journal of efforts knows only the words saved from a translation.
    deps.vocabularyRepository.countAddedBetween(userId, start, end),
    deps.learningMistakeRepository.countDue(userId, now),
    // Up to today: what is practised now must not change what today's plan offered.
    deps.productEventRepository.lastPractised(userId, start),
  ]);
  const freshIn = await freshWords(deps, userId, { settings, levels }, timezone, now);
  const lastDone = new Map(practised.map(({ mode, at }) => [mode, at]));
  const reviewed = events.filter(({ kind }) => kind === "review").length;
  const day = localDayKey(timezone, now);

  const plan = (lang: string, range: PlacementRange): PathPlan => {
    const state = states.find((item) => item.lang === lang);
    const minutes = state && isPace(state.minutes) ? state.minutes : DEFAULT_PATH_MINUTES;
    const goal = pathGoal(range, goalLevelOf(levels, lang));
    const level = nextLevel(range);
    const steps = pathSteps(level).map((step) => ({ ...step, done: state?.steps.includes(step.id) ?? false }));
    const fresh = freshIn(lang);
    return {
      goal,
      minutes,
      arrivals: PATH_MINUTES.map((pace) => ({ minutes: pace, at: pathArrival(range, goal, pace, now) })),
      started: state?.startedOn === day,
      tasks: dayTasks(minutes, {
        due,
        reviewed,
        saved,
        fresh: fresh.length,
        learned: fresh.filter(({ learned }) => learned).length,
        practiced: state?.practicedOn === day,
      }),
      eased: hasBacklog(minutes, { due, reviewed }),
      practice: practiceToday(steps.find(({ done }) => !done) ?? (steps[0] as PathStep), { lastDone, dueMistakes }),
      level,
      steps,
    };
  };
  return new Map(results.map((result) => [result.lang, plan(result.lang, result)]));
}

/** The level the learner works at on the Path; the settings hold the one they aim at. */
export async function levelAhead(
  deps: Pick<LearningPathDeps, "placementRepository">,
  userId: number,
  lang: string,
): Promise<CefrLevel | undefined> {
  const found = (await deps.placementRepository.latest(userId)).find((result) => result.lang === lang);
  return found && nextLevel(found);
}

/** What a word game opened from the plan deals first: words saved lately and not answered right today. */
export async function wordsToLearn(
  deps: FreshWordsDeps & Pick<LearningPathDeps, "userRepository">,
  userId: number,
  lang: string,
  timezone: string,
  now: Date,
): Promise<number[]> {
  const [settings, levels] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.userRepository.getLanguageLevels(userId),
  ]);
  const freshIn = await freshWords(deps, userId, { settings, levels }, timezone, now);
  return freshIn(lang).flatMap(({ entryId, learned }) => (learned ? [] : [entryId]));
}
