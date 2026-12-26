import { GAMES, isGamesPage, type LearnMode, modeOf } from "./learn-modes";
import { featureAccess } from "./paid-features";
import type { PageName, PathLanguage, PathPlan } from "./types";

type PathTask = PathPlan["tasks"][number];

/** A stage of the day's plan. It stands in the address of the page it opens, so that page can lead on to the next. */
export interface PathStage {
  lang: string;
  task: PathTask["id"];
}

/** Which language's plan this device looked at last. */
export const PATH_LANG_KEY = "web.path.lang";

const STAGE = /^([a-z]{2,8})\.(review|words|learn|practice)$/;

export function pathStageIn(search: string): PathStage | null {
  const [, lang, task] = STAGE.exec(new URLSearchParams(search).get("path") ?? "") ?? [];
  return lang && task ? { lang, task: task as PathStage["task"] } : null;
}

export function inStage(href: string, { lang, task }: PathStage): string {
  return `${href}?path=${lang}.${task}`;
}

export function currentStep(plan: PathPlan): PathPlan["steps"][number] | null {
  return plan.steps.find(({ done }) => !done) ?? null;
}

/** Only what opens for this learner, the best first; collecting words is open to everyone. */
export function practiceModes(plan: PathPlan): LearnMode[] {
  const open = plan.practice.filter((page) => featureAccess(page) === "ok");
  return (open.length > 0 ? open : (["pick"] as const)).map(modeOf);
}

/** What the practice of the day is about: the step, or the learner's own mistakes. */
export function practiceText(plan: PathPlan): string | null {
  if (practiceModes(plan)[0]?.page === "mistakes") return "web.path.practiceMistakes";
  const step = currentStep(plan);
  return step && `web.path.step.${step.id}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** They ask the words of the dictionary and record every answer: one has them recognised, the other spelled. */
const LEARN_GAMES = GAMES.filter(({ page }) => page === "feed" || page === "snake");

/** The two take turns by the day. With both closed the words are left to the cards. */
function learnHref(now: Date): string {
  const open = LEARN_GAMES.filter(({ page }) => featureAccess(page) === "ok");
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);
  return open[day % open.length]?.href ?? "/review/";
}

export function stageHref(lang: string, plan: PathPlan, task: PathTask["id"], now = new Date()): string {
  const page = {
    review: "/review/",
    words: modeOf("pick").href,
    learn: learnHref(now),
    practice: practiceModes(plan)[0]?.href ?? "/learn/",
  }[task];
  return inStage(page, { lang, task });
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
export function stageOfPage(plan: PathPlan, page: PageName): PathTask["id"] | null {
  const id =
    page === "review"
      ? "review"
      : page === "pick"
        ? "words"
        : practiceModes(plan).some((mode) => mode.page === page)
          ? "practice"
          : null;
  return plan.tasks.some((task) => task.id === id) ? id : null;
}

const UNGUIDED: readonly PageName[] = ["welcome", "path", "progress", "settings", "plan", "promo", "extension", "kids"];

/** Not over the Path itself, the account and paying, or a game, which takes the whole screen. */
export function isGuided(page: PageName): boolean {
  return !UNGUIDED.includes(page) && !isGamesPage(page);
}
