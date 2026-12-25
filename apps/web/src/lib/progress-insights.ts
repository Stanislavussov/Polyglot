import type { ProgressMetrics } from "./types";

export type InsightKey =
  | "todayDone"
  | "weekRhythm"
  | "known"
  | "learning"
  | "reviewDue"
  | "todayTodo"
  | "weekTodo"
  | "firstWord";

export interface Insight {
  key: InsightKey;
  params: Record<string, number>;
}

const MAX_ITEMS = 3;

export function progressInsights(metrics: ProgressMetrics): { good: Insight[]; improve: Insight[] } {
  if (metrics.words === 0) return { good: [], improve: [{ key: "firstWord", params: {} }] };

  const good: Insight[] = [];
  const improve: Insight[] = [];
  // What was learned comes first: attendance alone read as "nothing happened" after a session.
  const known = metrics.stages.known + metrics.stages.mature;
  if (known > 0) good.push({ key: "known", params: { count: known } });
  else if (metrics.stages.learning > 0) good.push({ key: "learning", params: { count: metrics.stages.learning } });
  if (metrics.due > 0) improve.push({ key: "reviewDue", params: { count: metrics.due } });

  const ladder = metrics.ladder;
  if (ladder) {
    const { day, week } = ladder;
    if (day.done) good.push({ key: "todayDone", params: {} });
    else improve.push({ key: "todayTodo", params: { left: Math.max(day.target - day.reviews, 0) } });

    if (week.met) good.push({ key: "weekRhythm", params: { days: week.days } });
    else improve.push({ key: "weekTodo", params: { left: Math.max(week.target - week.days, 0) } });
  }

  return { good: good.slice(0, MAX_ITEMS), improve: improve.slice(0, MAX_ITEMS) };
}
