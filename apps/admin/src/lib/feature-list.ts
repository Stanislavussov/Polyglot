import type { FeatureAnswer, FeatureListItem, FeatureListResponse } from "./api";

export const EVERYTHING = "All";

export interface FeatureRow {
  item: FeatureListItem;
  /** A piece of the feature above it. */
  part: boolean;
}

const rowsOf = (items: FeatureListItem[]): FeatureRow[] =>
  items.flatMap((item) => [{ item, part: false }, ...item.parts.map((part) => ({ item: part, part: true }))]);

export function answerText(answer: FeatureAnswer): string {
  if (!answer) return "—";
  if (answer.count === null) return "✓";
  const count = answer.per === "lifetime" ? `${answer.count} in all` : `${answer.count} a ${answer.per}`;
  return answer.shared ? `${count}, shared` : count;
}

/** The filter's choices: everything, then each plan, then the roles, with how many features start there. */
export function groupsOf({ plans, sections }: FeatureListResponse): { name: string; count: number }[] {
  const rows = sections.flatMap(({ items }) => rowsOf(items));
  const names = new Set([...plans.map(({ label }) => label), ...rows.map(({ item }) => item.group)]);
  return [
    { name: EVERYTHING, count: rows.length },
    ...[...names].map((name) => ({ name, count: rows.filter(({ item }) => item.group === name).length })),
  ];
}

/** Categories with their sections; what the filter leaves empty is not shown. */
export function sectionsOf({ sections }: FeatureListResponse, group: string) {
  const categories = new Map<string, { name: string; rows: FeatureRow[] }[]>();
  for (const { category, name, items } of sections) {
    const rows = rowsOf(items).filter(({ item }) => group === EVERYTHING || item.group === group);
    if (rows.length > 0) categories.set(category, [...(categories.get(category) ?? []), { name, rows }]);
  }
  return [...categories].map(([name, list]) => ({ name, sections: list }));
}
