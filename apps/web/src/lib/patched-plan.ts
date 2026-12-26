import type { PathPatch, PathPlan, PathTask } from "./types";

/** What a change does to the plan, so the page shows it before the server has answered. */
export function patchedPlan(plan: PathPlan, patch: PathPatch): PathPlan {
  const practised = (tasks: PathTask[]) =>
    tasks.map((task) =>
      task.id === "practice" && patch.practicedToday !== undefined
        ? { ...task, done: patch.practicedToday, count: patch.practicedToday ? 1 : 0 }
        : task,
    );
  // Another pace is another day: how much of it is done is counted anew, by the server's own rule.
  const paced = plan.arrivals.find(({ minutes }) => minutes === patch.minutes);
  // Half-way, another length keeps the days walked.
  const walked = plan.short?.over === false ? plan.short : { day: 1, over: false, practised: [] };
  const short = patch.short && { ...walked, days: patch.short, day: Math.min(patch.short, walked.day) };
  return {
    ...plan,
    short: short === undefined ? plan.short : short,
    minutes: patch.minutes ?? plan.minutes,
    started: patch.started ?? plan.started,
    note: patch.note === undefined ? plan.note : patch.note || null,
    stages: plan.stages.map((stage) => ({
      ...stage,
      skills: stage.skills.map((skill) =>
        skill.id === patch.skill?.id ? { ...skill, done: patch.skill.done } : skill,
      ),
    })),
    arrivals: plan.arrivals.map((pace) => ({ ...pace, tasks: practised(pace.tasks) })),
    tasks: practised(paced?.tasks ?? plan.tasks),
  };
}
