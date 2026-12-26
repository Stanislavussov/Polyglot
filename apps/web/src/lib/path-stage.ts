import { type LearnMode, modeOf } from "./learn-modes";
import { featureAccess } from "./paid-features";
import type { PathPlan } from "./types";

type PathTask = PathPlan["tasks"][number];

/** A stage of the day's plan. It stands in the address of the page it opens, so that page can lead on to the next. */
export interface PathStage {
  lang: string;
  task: PathTask["id"];
}

const STAGE = /^([a-z]{2,8})\.(review|words|practice)$/;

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

/** Only what opens for this learner; collecting words is open to everyone. */
export function practiceModes(plan: PathPlan): LearnMode[] {
  const open = (currentStep(plan) ?? plan.steps[0])?.practice.filter((page) => featureAccess(page) === "ok") ?? [];
  return (open.length > 0 ? open : (["pick"] as const)).map(modeOf);
}

export function stageHref(lang: string, plan: PathPlan, task: PathTask["id"]): string {
  const page = { review: "/review/", words: modeOf("pick").href, practice: practiceModes(plan)[0]?.href ?? "/learn/" }[
    task
  ];
  return inStage(page, { lang, task });
}

/** Null after the last one: what was skipped on the way waits on the Path itself. */
export function nextStage(plan: PathPlan, current: PathTask["id"]): PathTask | null {
  const here = plan.tasks.findIndex(({ id }) => id === current);
  return plan.tasks.slice(here + 1).find(({ done }) => !done) ?? null;
}
