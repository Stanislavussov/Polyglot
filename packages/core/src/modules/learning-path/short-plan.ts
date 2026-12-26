/** Ships to the browser through `@polyglot/core/short-plan`, so it imports nothing. */

export const SHORT_PLAN_DAYS = [7, 14, 30] as const;
export type ShortPlanDays = (typeof SHORT_PLAN_DAYS)[number];

export const isShortPlan = (days: number | null | undefined): days is ShortPlanDays =>
  (SHORT_PLAN_DAYS as readonly (number | null | undefined)[]).includes(days);

export interface ShortPlanDay {
  /** Which day of study today is, from 1. */
  day: number;
  /** All its days are behind the learner; the last one only with what it asked for. */
  over: boolean;
}

/**
 * Days of study, in a row or not: a day missed takes nothing away. Days are `YYYY-MM-DD` on the learner's calendar.
 * `todayDone`: nothing is left of today's plan, so the route does not end under a learner half-way through a day.
 */
export function shortPlanDay(
  days: ShortPlanDays,
  { from, today, studied, todayDone }: { from: string; today: string; studied: Iterable<string>; todayDone: boolean },
): ShortPlanDay {
  const before = new Set([...studied].filter((day) => day >= from && day < today)).size;
  return { day: Math.min(days, before + 1), over: before + (todayDone ? 1 : 0) >= days };
}

/** What stands ahead in this many days, a skill a day: the parts of the level they come from. `all`: every step still open fits in. */
export function aheadIn<S extends { title: string; skills: readonly { done: boolean }[] }>(
  days: ShortPlanDays,
  stages: readonly S[],
): { titles: string[]; all: boolean } {
  let left: number = days;
  const titles: string[] = [];
  for (const { title, skills } of stages) {
    const open = skills.filter(({ done }) => !done).length;
    if (open === 0) continue;
    if (left <= 0) return { titles, all: false };
    titles.push(title);
    left -= open;
  }
  return { titles, all: left >= 0 };
}
