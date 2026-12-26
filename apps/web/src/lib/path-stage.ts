import { currentSkill, skillsInTurn } from "@polyglot/core/current-skill";
import { type GamePage, isGamesPage } from "./learn-modes";
import type { PageName, PathLanguage, PathPlan, PathSkill } from "./types";

type PathTask = PathPlan["tasks"][number];

/** The parts of a day done away from the Path. A scene is played on the Path itself. */
type AwayTask = Exclude<PathTask["id"], "practice">;

/** A part of the day's plan. It stands in the address of the page it opens, so that page can lead on to the next. */
export interface DayStage {
  lang: string;
  task: AwayTask;
}

/** Which language's plan this device looked at last. */
export const PATH_LANG_KEY = "web.path.lang";

const STAGE = /^([a-z]{2,8})\.(review|words|learn)$/;

export function pathStageIn(search: string): DayStage | null {
  const [, lang, task] = STAGE.exec(new URLSearchParams(search).get("path") ?? "") ?? [];
  return lang && task ? { lang, task: task as AwayTask } : null;
}

export function inStage(href: string, { lang, task }: DayStage): string {
  return `${href}?path=${lang}.${task}`;
}

export function pathSkills(plan: PathPlan): PathSkill[] {
  return plan.stages.flatMap(({ skills }) => skills);
}

/** The skill of the day's scene. With every one ticked it is one of them again, another each day: the day still has a scene. */
export function skillOfDay(plan: PathPlan, now = new Date()): PathSkill | null {
  const all = pathSkills(plan);
  return currentSkill(plan) ?? all[now.getDate() % all.length] ?? null;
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

export function stageHref(lang: string, plan: PathPlan, task: PathTask["id"]): string {
  if (task !== "practice") return inStage(AWAY_PAGE[task], { lang, task });
  const skill = skillOfDay(plan);
  return skill ? skillHref(lang, skill.id) : "/path/";
}

/**
 * Where the words of a stage can be played instead. To repeat is to spell a word from memory; a new one is only recognised
 * at first. The snake is no choice for `learn`: only the other game deals the words never recalled yet.
 */
const STAGE_GAMES: Readonly<Record<PathTask["id"], readonly GamePage[]>> = {
  review: ["snake", "feed"],
  learn: ["feed"],
  words: [],
  practice: [],
};

/** Null when this part of the day has no game, or this learner may open none of them. */
export function gameOf(
  lang: string,
  task: PathTask["id"],
  opens: (game: GamePage) => boolean,
): { page: GamePage; href: string } | null {
  const page = STAGE_GAMES[task].find(opens);
  return page && task !== "practice" ? { page, href: inStage(`/learn/${page}/`, { lang, task }) } : null;
}

/** Null after the last one: what was skipped on the way waits on the Path itself. */
export function nextStage(plan: PathPlan, current: PathTask["id"]): PathTask | null {
  const here = plan.tasks.findIndex(({ id }) => id === current);
  return plan.tasks.slice(here + 1).find(({ done }) => !done) ?? null;
}

/** The plan followed away from the Path: of the language last looked at there, else the first that has one. */
export function planInUse(languages: PathLanguage[], chosen: string | null): { lang: string; plan: PathPlan } | null {
  const planned = languages.flatMap(({ lang, plan }) => (plan ? [{ lang, plan }] : []));
  return planned.find(({ lang }) => lang === chosen) ?? planned[0] ?? null;
}

/** The stage a page serves when it was opened past the Path, from the menu. */
export function stageOfPage(plan: PathPlan, page: PageName): AwayTask | null {
  const id = page === "review" ? "review" : page === "pick" ? "words" : null;
  return plan.tasks.some((task) => task.id === id) ? id : null;
}

const UNGUIDED: readonly PageName[] = ["welcome", "path", "progress", "settings", "plan", "promo", "extension", "kids"];

/** Not over the Path itself, the account and paying, or a game, which takes the whole screen. */
export function isGuided(page: PageName): boolean {
  return !UNGUIDED.includes(page) && !isGamesPage(page);
}
