import type {
  LearningPathRepository,
  LearningPathState,
  PathAdvice,
  SummarySpan,
} from "../../ports/learning-path.repository.js";
import type { PathDeedKept, PathJournalRepository } from "../../ports/path-journal.repository.js";
import type { PlacementRepository, PlacementResult } from "../../ports/placement.repository.js";
import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { StudyDayRepository } from "../../ports/study-day.repository.js";
import type { UserLearningLanguage } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { type CefrLevel, goalLevelOf } from "../../shared/cefr.js";
import { localDayBounds, localDayKey, localMidnight } from "../momentum/momentum.math.js";
import { isActiveDayKind, learningDays } from "../momentum/progress-goals.js";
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
import type { SkillText } from "./map/types.js";
import { isShortPlan, type ShortPlanDay, type ShortPlanDays, shortPlanDay } from "./short-plan.js";

export interface LearningPathDeps {
  placementRepository: Pick<PlacementRepository, "latest">;
  learningPathRepository: LearningPathRepository;
  progressRepository: Pick<ProgressRepository, "listActivityEvents">;
  vocabularyRepository: Pick<VocabularyRepository, "countForDay" | "countAddedBetween">;
  studyDayRepository: Pick<StudyDayRepository, "since">;
  pathJournalRepository: Pick<PathJournalRepository, "between">;
  userRepository: { getLanguageLevels(userId: number): Promise<UserLearningLanguage[]> };
}

export interface PlannedStage {
  id: string;
  title: string;
  skills: (SkillText & { id: string; done: boolean })[];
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

/** `scenes`: whether this learner may play them. The plan for each language whose level is known. Words and cards are counted over all languages, as reviewing is. */
export async function learningPlans(
  deps: LearningPathDeps,
  userId: number,
  { timezone, interfaceLang, scenes, now }: { timezone: string; interfaceLang: string; scenes: boolean; now: Date },
): Promise<Map<string, PathPlan>> {
  const results = await deps.placementRepository.latest(userId);
  if (results.length === 0) return new Map();
  const { start, end } = localDayBounds(timezone, now);
  const [states, levels, events, words, saved] = await Promise.all([
    deps.learningPathRepository.list(userId),
    deps.userRepository.getLanguageLevels(userId),
    deps.progressRepository.listActivityEvents(userId, new Date(now.getTime() - STUDY_WINDOW_MS), now),
    deps.vocabularyRepository.countForDay(userId, now, { start, end }),
    // From the dictionary itself: the journal of efforts knows only the words saved from a translation.
    deps.vocabularyRepository.countAddedBetween(userId, start, end),
  ]);
  const day = localDayKey(timezone, now);
  const textLang = skillTextLang(interfaceLang);
  const walked = await shortRouteDeeds(deps, userId, states, timezone, now);

  const plan = (range: PlacementResult): PathPlan => {
    const { lang, takenAt: plannedAt } = range;
    const state = states.find((item) => item.lang === lang);
    const minutes = state && isPace(state.minutes) ? state.minutes : DEFAULT_PATH_MINUTES;
    const goal = pathGoal(range, goalLevelOf(levels, lang));
    const level = nextLevel(range);
    const done = doneSkills(state?.steps ?? []);
    const today = { ...words, saved, practiced: state?.practicedOn === day, scenes };
    const studiedSince = (from: Date) =>
      learningDays(
        events.filter(({ occurredAt }) => occurredAt >= from),
        timezone,
      );
    const tasks = dayTasks(minutes, today);
    const short = (): ShortRoute | null => {
      if (!isShortPlan(state?.shortDays) || !state.shortFrom) return null;
      const { shortDays: days, shortFrom: from } = state;
      const deeds = walked.deeds.filter((one) => one.lang === lang && localDayKey(timezone, one.at) >= from);
      const skills = deeds.flatMap(({ deed }) => ("skill" in deed && done.has(deed.skill) ? [deed.skill] : []));
      const studied = [
        ...walked.days,
        ...events.filter(({ kind }) => isActiveDayKind(kind)).map((event) => localDayKey(timezone, event.occurredAt)),
        // A scene is study too, and the journal of efforts does not know it.
        ...deeds.filter(({ deed }) => deed.kind === "scene").map(({ at }) => localDayKey(timezone, at)),
      ];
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
        skills: skills.map((skill) => ({ id: skill.id, ...skill.text[textLang], done: done.has(skill.id) })),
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
  return new Map(results.map((result) => [result.lang, plan(result)]));
}

/** What the short routes of all languages are counted from. Read only while there is one. */
async function shortRouteDeeds(
  { studyDayRepository, pathJournalRepository }: Pick<LearningPathDeps, "studyDayRepository" | "pathJournalRepository">,
  userId: number,
  states: readonly LearningPathState[],
  timezone: string,
  now: Date,
): Promise<{ days: string[]; deeds: PathDeedKept[] }> {
  const [first] = states.flatMap(({ shortDays, shortFrom }) => (shortDays && shortFrom ? [shortFrom] : [])).sort();
  if (!first) return { days: [], deeds: [] };
  const [year = 0, month = 1, date = 1] = first.split("-").map(Number);
  const [days, deeds] = await Promise.all([
    studyDayRepository.since(userId, first),
    pathJournalRepository.between(userId, localMidnight(timezone, year, month, date), now),
  ]);
  return { days, deeds };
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
