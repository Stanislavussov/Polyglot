import { currentSkill, skillsInTurn } from "@polyglot/core/current-skill";
import { isGamesPage } from "./learn-modes";
import type { PageName, PathLanguage, PathPlan, PathSkill } from "./types";

export type PathTask = PathPlan["tasks"][number];

/** The parts of a day done away from the Path. A scene is played on the Path itself. */
type AwayTask = Exclude<PathTask["id"], "practice">;

/** A part of the day's plan. It stands in the address of the page it opens, so that page can lead on to the next. */
export interface DayStage {
  lang: string;
  task: AwayTask;
}

/** What a page opened from the plan is to deal: words of its language, and of which part of the day, unless the day is over. */
export type PlanDeal = Pick<DayStage, "lang"> & Partial<DayStage>;

/** Where the learner is on the day's plan. `skill`: of a scene under way. */
export interface PathPlace {
  lang: string;
  task: PathTask["id"];
  skill?: string;
}

/** What the learner sees of a day: saving new words and learning them are one part of it, not two. */
export interface DayPart {
  id: "review" | "new" | "practice";
  /** The stage of it to do next; with all done, its last one. */
  task: PathTask;
  done: boolean;
  /** How much of it is done, from 0 to 1. Its stages weigh the same: ten words saved are half of ten new words. */
  share: number;
}

/** The short names of the parts, one line on a phone in any language. */
export const PART_NAME: Readonly<Record<DayPart["id"], string>> = {
  review: "web.review.title",
  new: "web.review.learnTitle",
  practice: "web.path.task.practice",
};

/** What the button of a stage does, in words: "Continue" did not say with what. */
export const TASK_ACTION: Readonly<Record<PathTask["id"], string>> = {
  review: "web.path.do.review",
  words: "web.path.do.words",
  learn: "web.path.do.learn",
  practice: "web.path.task.practice",
};

export function partOf(task: PathTask["id"]): DayPart["id"] {
  return task === "words" || task === "learn" ? "new" : task;
}

export function dayParts(plan: PathPlan): DayPart[] {
  return (["review", "new", "practice"] as const).flatMap((id) => {
    const tasks = plan.tasks.filter((task) => partOf(task.id) === id);
    const task = tasks.find(({ done }) => !done) ?? tasks.at(-1);
    const share = (one: PathTask) => (one.done ? 1 : Math.min(1, one.count / Math.max(1, one.target)));
    return task
      ? [{ id, task, done: task.done, share: tasks.reduce((sum, one) => sum + share(one), 0) / tasks.length }]
      : [];
  });
}

/** Which language's plan this device looked at last. */
export const PATH_LANG_KEY = "web.path.lang";

const STAGE = /^([a-z]{2,8})\.(review|words|learn)$/;

export function pathStageIn(search: string): DayStage | null {
  const [, lang, task] = STAGE.exec(new URLSearchParams(search).get("path") ?? "") ?? [];
  return lang && task ? { lang, task: task as AwayTask } : null;
}

/** `?lang=cs`: opened from the plan and in its language, though no part of the day (`inPlanLang`). */
export function planLangIn(search: string): string | undefined {
  return /^[a-z]{2,8}$/.exec(new URLSearchParams(search).get("lang") ?? "")?.[0];
}

export function planDealIn(search: string): PlanDeal | null {
  const lang = planLangIn(search);
  return pathStageIn(search) ?? (lang ? { lang } : null);
}

export function inStage(href: string, { lang, task }: DayStage): string {
  return `${href}?path=${lang}.${task}`;
}

export function pathSkills(plan: PathPlan): PathSkill[] {
  return plan.stages.flatMap(({ skills }) => skills);
}

/** The skill of the day's scene: the one begun (`begun`) and not finished, else the current one. With every one ticked it is one of them again, another each day: the day still has a scene. */
export function skillOfDay(plan: PathPlan, begun?: string, now = new Date()): PathSkill | null {
  const all = pathSkills(plan);
  const left = all.find(({ id, done }) => id === begun && !done);
  return left ?? stepByDay(plan) ?? currentSkill(plan) ?? all[now.getDate() % all.length] ?? null;
}

/** A short route without scenes: nothing there ticks a step, so the days themselves lead from one to the next. */
function stepByDay(plan: PathPlan): PathSkill | null {
  if (!plan.short || plan.tasks.some(({ id }) => id === "practice")) return null;
  const open = skillsInTurn(plan).filter(({ done }) => !done);
  return open[Math.max(0, plan.short.day - 1 - plan.short.practised.length) % open.length] ?? null;
}

/** After this one: what the advice puts first, then the next still open, then one passed over on the way; null when none is left. */
export function skillAfter(plan: PathPlan, id: string): PathSkill | null {
  const all = pathSkills(plan);
  const here = all.findIndex((skill) => skill.id === id);
  const first = skillsInTurn(plan).slice(0, plan.advice?.focus.length ?? 0);
  return (
    [...first, ...all.slice(here + 1), ...all.slice(0, here)].find((skill) => !skill.done && skill.id !== id) ?? null
  );
}

export function skillHref(lang: string, id: string): string {
  return `/path/?lang=${lang}&skill=${id}`;
}

const AWAY_PAGE: Readonly<Record<AwayTask, string>> = { review: "/review/", words: "/learn/pick/", learn: "/review/" };

export function stageHref(lang: string, plan: PathPlan, task: PathTask["id"], begun?: string): string {
  if (task !== "practice") return inStage(AWAY_PAGE[task], { lang, task });
  const skill = skillOfDay(plan, begun);
  return skill ? skillHref(lang, skill.id) : "/path/";
}

/** After the last one come those skipped on the way; null when nothing but this one may be left. */
export function nextStage(plan: PathPlan, current: PathTask["id"]): PathTask | null {
  const here = plan.tasks.findIndex(({ id }) => id === current);
  return [...plan.tasks.slice(here + 1), ...plan.tasks.slice(0, Math.max(here, 0))].find(({ done }) => !done) ?? null;
}

/** What to do now: the stage left half-way, else the next one after it, else the first still open; null when the day is done. */
export function stageDue(plan: PathPlan, place: Pick<PathPlace, "task"> | null): PathTask | null {
  const left = plan.tasks.find(({ id, done }) => id === place?.task && !done);
  if (left) return left;
  return place ? nextStage(plan, place.task) : (plan.tasks.find(({ done }) => !done) ?? null);
}

/** The plan to follow: of the language last looked at on this device, else the one set out on today on another, else the first that has one. */
export function planInUse(languages: PathLanguage[], chosen: string | null): { lang: string; plan: PathPlan } | null {
  const planned = languages.flatMap(({ lang, plan }) => (plan ? [{ lang, plan }] : []));
  return planned.find(({ lang }) => lang === chosen) ?? planned.find(({ plan }) => plan.started) ?? planned[0] ?? null;
}

/**
 * The stage a page serves when it was opened past the Path, from the menu. Not Review: its deck there mixes in words never
 * recalled, which "repeat words" does not count, and ten cards later the bar would still say nought of ten.
 */
export function stageOfPage(plan: PathPlan, page: PageName): AwayTask | null {
  return page === "pick" && plan.tasks.some(({ id }) => id === "words") ? "words" : null;
}

const UNGUIDED: readonly PageName[] = ["welcome", "path", "progress", "settings", "plan", "promo", "extension", "kids"];

/** Not over the Path itself, the account and paying, or a game, which takes the whole screen. */
export function isGuided(page: PageName): boolean {
  return !UNGUIDED.includes(page) && !isGamesPage(page);
}
