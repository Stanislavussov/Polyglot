import type {
  LearningPathRepository,
  LearningPathState,
  PathAdvice,
  SummarySpan,
} from "../../ports/learning-path.repository.js";
import type { PathDeedKept, PathJournalRepository } from "../../ports/path-journal.repository.js";
import type { PlacementRepository, PlacementResult } from "../../ports/placement.repository.js";
import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { UserLearningLanguage } from "../../ports/user.repository.js";
import type { DayWordCounts, VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { type CefrLevel, goalLevelOf } from "../../shared/cefr.js";
import { localDayBounds, localDayKey, localDayOf } from "../momentum/momentum.math.js";
import { learningDays } from "../momentum/progress-goals.js";
import { freshSummary, isSummaryDue, STUDY_WINDOW_MS, SUMMARY_SPANS } from "./advice.js";
import {
  DEFAULT_PATH_MINUTES,
  dayTasks,
  nextLevel,
  PATH_MINUTES,
  type PathMinutes,
  type PathTask,
  pathArrival,
  pathGoal,
} from "./learning-path.js";
import { doneSkills, findSkill, pathStages, skillTextLang } from "./map/map.js";
import { type ShelfView, shelfView } from "./map/shelf.js";
import type { SkillText } from "./map/types.js";
import { isShortPlan, type ShortPlanDay, type ShortPlanDays, shortPlanDay } from "./short-plan.js";

export interface LearningPathDeps {
  placementRepository: Pick<PlacementRepository, "latest">;
  learningPathRepository: LearningPathRepository;
  progressRepository: Pick<ProgressRepository, "listActivityEvents">;
  vocabularyRepository: Pick<VocabularyRepository, "countForDay" | "countAddedBetween" | "listStudied">;
  pathJournalRepository: Pick<PathJournalRepository, "between">;
  userRepository: { getLanguageLevels(userId: number): Promise<UserLearningLanguage[]> };
}

export interface PlannedStage {
  id: string;
  title: string;
  skills: (SkillText & { id: string; done: boolean; shelf?: ShelfView })[];
}

export interface ShortRoute extends ShortPlanDay {
  days: ShortPlanDays;
  /** The skills practised on it, titled in the interface language. */
  practised: { id: string; title: string }[];
}

export interface PathPlan {
  /** When the level was found, and the plan with it. */
  plannedAt: Date;
  goal: CefrLevel;
  minutes: PathMinutes;
  /** For every pace, so a learner sees what another one would change. */
  arrivals: { minutes: PathMinutes; at: Date; tasks: PathTask[] }[];
  /** Set out on today and not put away: on any device the site leads through what is left. */
  started: boolean;
  tasks: PathTask[];
  level: CefrLevel;
  stages: PlannedStage[];
  /** The summary of the week. */
  advice: PathAdvice | null;
  /** The summary of the month, for the learner to read. */
  month: string | null;
  /** What the learner wrote to themselves. The page opens it only when asked. */
  note: string | null;
  /** The short route under way or just walked; null on the Ascent itself. */
  short: ShortRoute | null;
  /** What it is time to sum up. */
  summariesDue: SummarySpan[];
}

const isPace = (minutes: number): minutes is PathMinutes => (PATH_MINUTES as readonly number[]).includes(minutes);

/** `scenes`: whether this learner may play them. The plan for each language whose level is known, counting only the words of that language. */
export async function learningPlans(
  deps: LearningPathDeps,
  userId: number,
  { timezone, interfaceLang, scenes, now }: { timezone: string; interfaceLang: string; scenes: boolean; now: Date },
): Promise<Map<string, PathPlan>> {
  const results = await deps.placementRepository.latest(userId);
  if (results.length === 0) return new Map();
  const { start, end } = localDayBounds(timezone, now);
  const [states, levels, events, counts] = await Promise.all([
    deps.learningPathRepository.list(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.progressRepository.listActivityEvents(userId, new Date(now.getTime() - STUDY_WINDOW_MS), now),
    Promise.all(
      results.map(async ({ lang }) => {
        const [words, saved] = await Promise.all([
          deps.vocabularyRepository.countForDay(userId, now, { start, end }, lang),
          // From the dictionary itself: the journal of efforts knows only the words saved from a translation.
          deps.vocabularyRepository.countAddedBetween(userId, start, end, lang),
        ]);
        return { ...words, saved };
      }),
    ),
  ]);
  const day = localDayKey(timezone, now);
  const textLang = skillTextLang(interfaceLang);
  const walked = await shortRoutesWalked(deps, userId, states, timezone, now);

  const plan = (range: PlacementResult, words: DayWordCounts & { saved: number }): PathPlan => {
    const { lang, takenAt: plannedAt } = range;
    const state = states.find((item) => item.lang === lang);
    const minutes = state && isPace(state.minutes) ? state.minutes : DEFAULT_PATH_MINUTES;
    const goal = pathGoal(range, goalLevelOf(levels, lang));
    const level = nextLevel(range);
    const done = doneSkills(state?.steps ?? []);
    const today = { ...words, practiced: state?.practicedOn === day, scenes };
    const studiedSince = (from: Date) =>
      learningDays(
        events.filter(({ occurredAt }) => occurredAt >= from),
        timezone,
      );
    const tasks = dayTasks(minutes, today);
    const short = (): ShortRoute | null => {
      const route = walked.get(lang);
      if (!route) return null;
      const { days, from, studied, deeds } = route;
      const skills = deeds.flatMap(({ deed }) => ("skill" in deed && done.has(deed.skill) ? [deed.skill] : []));
      const todayDone = tasks.length > 0 && tasks.every((task) => task.done);
      return {
        days,
        ...shortPlanDay(days, { from, today: day, studied, todayDone }),
        practised: [...new Set(skills)].flatMap((id) => {
          const found = findSkill(id);
          return found ? [{ id, title: found.skill.text[textLang].title }] : [];
        }),
      };
    };
    const saidAt = { week: state?.advisedAt ?? null, month: state?.monthAt ?? null };
    return {
      plannedAt,
      goal,
      minutes,
      arrivals: PATH_MINUTES.map((pace) => ({
        minutes: pace,
        at: pathArrival(range, goal, pace, now),
        tasks: dayTasks(pace, today),
      })),
      started: state?.startedOn === day,
      tasks,
      level,
      stages: pathStages(level).map(({ id, title, skills }) => ({
        id,
        title: title[textLang],
        skills: skills.map(({ id: skillId, text, shelf }) => ({
          id: skillId,
          ...text[textLang],
          done: done.has(skillId),
          ...(shelf && { shelf: shelfView(shelf, textLang) }),
        })),
      })),
      advice: freshSummary("week", { said: state?.advice ?? null, saidAt: saidAt.week }, plannedAt, now),
      month: freshSummary("month", { said: state?.month ?? null, saidAt: saidAt.month }, plannedAt, now)?.text ?? null,
      note: state?.note ?? null,
      short: short(),
      summariesDue: SUMMARY_SPANS.filter((span) =>
        isSummaryDue(span, { plannedAt, saidAt: saidAt[span], studiedSince }, now),
      ),
    };
  };
  return new Map(
    results.flatMap((result, index) => {
      const words = counts[index];
      return words ? [[result.lang, plan(result, words)]] : [];
    }),
  );
}

interface RouteWalked {
  days: ShortPlanDays;
  from: string;
  studied: string[];
  deeds: PathDeedKept[];
}

/** By language, what was done since each short route began. Its days are those of its own language: words of it, or a scene in it. */
async function shortRoutesWalked(
  { vocabularyRepository, pathJournalRepository }: LearningPathDeps,
  userId: number,
  states: readonly LearningPathState[],
  timezone: string,
  now: Date,
): Promise<Map<string, RouteWalked>> {
  const walk = async ({
    lang,
    shortDays: days,
    shortFrom: from,
  }: LearningPathState): Promise<[string, RouteWalked][]> => {
    if (!isShortPlan(days) || !from) return [];
    const { start } = localDayOf(timezone, from);
    const [words, all] = await Promise.all([
      vocabularyRepository.listStudied(userId, { start, end: now }, lang),
      pathJournalRepository.between(userId, start, now),
    ]);
    const deeds = all.filter((kept) => kept.lang === lang);
    const scenes = deeds.filter(({ deed }) => deed.kind === "scene");
    const studied = [...words.saved, ...words.answered, ...scenes].map(({ at }) => localDayKey(timezone, at));
    return [[lang, { days, from, studied, deeds }]];
  };
  return new Map((await Promise.all(states.map(walk))).flat());
}

/** One tick at a time: a list sent whole would drop what was ticked on another level or device. */
export async function tickSkill(
  repository: LearningPathRepository,
  userId: number,
  lang: string,
  { id, done }: { id: string; done: boolean },
): Promise<string[]> {
  const state = (await repository.list(userId)).find((item) => item.lang === lang);
  const skills = doneSkills(state?.steps ?? []);
  if (done) skills.add(id);
  else skills.delete(id);
  return [...skills];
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
