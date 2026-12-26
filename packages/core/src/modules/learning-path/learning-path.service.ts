import type { LearningPathRepository } from "../../ports/learning-path.repository.js";
import type { PlacementRepository } from "../../ports/placement.repository.js";
import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { UserLearningLanguage } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { type CefrLevel, goalLevelOf } from "../../shared/cefr.js";
import { localDayBounds, localDayKey } from "../momentum/momentum.math.js";
import type { PlacementRange } from "../placement/placement.js";
import {
  DEFAULT_PATH_MINUTES,
  dayTasks,
  nextLevel,
  PATH_MINUTES,
  type PathMinutes,
  type PathStep,
  type PathTask,
  pathArrival,
  pathGoal,
  pathSteps,
} from "./learning-path.js";

export interface LearningPathDeps {
  placementRepository: Pick<PlacementRepository, "latest">;
  learningPathRepository: LearningPathRepository;
  progressRepository: Pick<ProgressRepository, "listActivityEvents">;
  vocabularyRepository: Pick<VocabularyRepository, "countDueForSrs" | "countAddedBetween">;
  userRepository: { getLanguageLevels(userId: number): Promise<UserLearningLanguage[]> };
}

export interface PathPlan {
  goal: CefrLevel;
  minutes: PathMinutes;
  /** For every pace, so a learner sees what another one would change. */
  arrivals: { minutes: PathMinutes; at: Date }[];
  /** Set out on today and not put away: on any device the site leads through what is left. */
  started: boolean;
  tasks: PathTask[];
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
  const [states, levels, events, due, saved] = await Promise.all([
    deps.learningPathRepository.list(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.progressRepository.listActivityEvents(userId, start, end),
    deps.vocabularyRepository.countDueForSrs(userId, now),
    // From the dictionary itself: the journal of efforts knows only the words saved from a translation.
    deps.vocabularyRepository.countAddedBetween(userId, start, end),
  ]);
  const reviewed = events.filter(({ kind }) => kind === "review").length;
  const day = localDayKey(timezone, now);

  const plan = (lang: string, range: PlacementRange): PathPlan => {
    const state = states.find((item) => item.lang === lang);
    const minutes = state && isPace(state.minutes) ? state.minutes : DEFAULT_PATH_MINUTES;
    const goal = pathGoal(range, goalLevelOf(levels, lang));
    const level = nextLevel(range);
    return {
      goal,
      minutes,
      arrivals: PATH_MINUTES.map((pace) => ({ minutes: pace, at: pathArrival(range, goal, pace, now) })),
      started: state?.startedOn === day,
      tasks: dayTasks(minutes, { due, reviewed, saved, practiced: state?.practicedOn === day }),
      level,
      steps: pathSteps(level).map((step) => ({ ...step, done: state?.steps.includes(step.id) ?? false })),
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
