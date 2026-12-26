import type { LearningMistakeRepository } from "../../ports/learning-mistake.repository.js";
import type { LearningPathRepository } from "../../ports/learning-path.repository.js";
import type { PlacementRepository } from "../../ports/placement.repository.js";
import type { ProductEventRepository } from "../../ports/product-event.repository.js";
import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { type CefrLevel, goalLevelOf } from "../../shared/cefr.js";
import type { SupportedLang } from "../i18n/index.js";
import { topicsInUse } from "../learning-topics/learning-topics.js";
import { localDayBounds, localDayKey } from "../momentum/momentum.math.js";
import { learningDays } from "../momentum/progress-goals.js";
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
import {
  CHECKUP_WINDOW_MS,
  type CheckupDeps,
  type CheckupShown,
  checkupDue,
  checkupInForce,
  checkupShown,
  makeCheckup,
  stepText,
} from "./path-checkup.js";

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
  /** What the last look at the progress says, until the learner has answered it. */
  checkup: CheckupShown | null;
  /** Time for a new one: the page asks for it. */
  checkupDue: boolean;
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
  const window = new Date(now.getTime() - CHECKUP_WINDOW_MS);
  const [settings, states, checkups, levels, events, due, saved, dueMistakes, practised] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.learningPathRepository.list(userId),
    deps.learningPathRepository.checkups(userId, window),
    deps.userRepository.getLanguageLevels(userId),
    deps.progressRepository.listActivityEvents(userId, window, end),
    deps.vocabularyRepository.countDueForSrs(userId, now),
    // From the dictionary itself: the journal of efforts knows only the words saved from a translation.
    deps.vocabularyRepository.countAddedBetween(userId, start, end),
    deps.learningMistakeRepository.countDue(userId, now),
    // Up to today: what is practised now must not change what today's plan offered.
    deps.productEventRepository.lastPractised(userId, start),
  ]);
  const freshIn = await freshWords(deps, userId, { settings, levels }, timezone, now);
  const yesterday = localDayBounds(timezone, new Date(start.getTime() - 1)).start;
  const lastDone = new Map(practised.map(({ mode, at }) => [mode, at]));
  const reviewed = events.filter(({ kind, occurredAt }) => kind === "review" && occurredAt >= start).length;
  const day = localDayKey(timezone, now);

  const plan = (lang: string, range: PlacementRange): PathPlan => {
    const state = states.find((item) => item.lang === lang);
    const minutes = state && isPace(state.minutes) ? state.minutes : DEFAULT_PATH_MINUTES;
    const goal = pathGoal(range, goalLevelOf(levels, lang));
    const level = nextLevel(range);
    const steps = pathSteps(level).map((step) => ({ ...step, done: state?.steps.includes(step.id) ?? false }));
    const fresh = freshIn(lang);
    const past = checkups.filter((item) => item.lang === lang);
    const { load, focus } = checkupInForce(past, day);
    return {
      goal,
      minutes,
      arrivals: PATH_MINUTES.map((pace) => ({ minutes: pace, at: pathArrival(range, goal, pace, now) })),
      started: state?.startedOn === day,
      tasks: dayTasks(
        minutes,
        {
          due,
          reviewed,
          saved,
          fresh: fresh.length,
          learned: fresh.filter(({ learned }) => learned).length,
          practiced: state?.practicedOn === day,
        },
        load,
      ),
      checkup: checkupShown(past, { day, now, written: settings?.interfaceLang ?? "en" }),
      checkupDue: checkupDue(past, { events, timezone, day, now }),
      eased: hasBacklog(minutes, { due, reviewed }),
      practice: practiceToday(steps.find(({ done }) => !done) ?? (steps[0] as PathStep), {
        lastDone,
        dueMistakes,
        focus,
        yesterday,
      }),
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

/** Looks at the progress once it is time to; then the plan of that language has something to say. */
export async function checkProgress(
  deps: LearningPathDeps & CheckupDeps,
  userId: number,
  lang: string,
  { written, timezone, now, model }: { written: SupportedLang; timezone: string; now: Date; model: string },
): Promise<boolean> {
  const plan = (await learningPlans(deps, userId, timezone, now)).get(lang);
  if (!plan?.checkupDue) return false;
  const window = new Date(now.getTime() - CHECKUP_WINDOW_MS);
  const [settings, events, wordsSaved, cardsWaiting] = await Promise.all([
    deps.userRepository.getSettings(userId),
    deps.progressRepository.listActivityEvents(userId, window, now),
    deps.vocabularyRepository.countAddedBetween(userId, window, now),
    deps.vocabularyRepository.countDueForSrs(userId, now),
  ]);
  const step = plan.steps.find(({ done }) => !done);
  const facts = {
    lang,
    written,
    goal: plan.goal,
    level: plan.level,
    step: step ? stepText(step.id, "en") : null,
    minutes: plan.minutes,
    topics: topicsInUse(settings),
    daysStudied: learningDays(events, timezone),
    wordsSaved,
    cardsWaiting,
  };
  return makeCheckup(deps, userId, facts, { day: localDayKey(timezone, now), now, model });
}
