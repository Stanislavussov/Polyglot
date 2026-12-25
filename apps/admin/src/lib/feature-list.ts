import type { FeatureAnswer, FeatureChange, FeatureListItem, FeatureListResponse } from "./api";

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
  const names = new Set([...plans.map(({ label }) => label), ...rows.map(({ item }) => item.group.label)]);
  return [
    { name: EVERYTHING, count: rows.length },
    ...[...names].map((name) => ({ name, count: rows.filter(({ item }) => item.group.label === name).length })),
  ];
}

/** Categories with their sections; what the filter leaves empty is not shown. */
export function sectionsOf({ sections }: FeatureListResponse, group: string) {
  const categories = new Map<string, { name: string; rows: FeatureRow[] }[]>();
  for (const { category, name, items } of sections) {
    const rows = rowsOf(items).filter(({ item }) => group === EVERYTHING || item.group.label === group);
    if (rows.length > 0) categories.set(category, [...(categories.get(category) ?? []), { name, rows }]);
  }
  return [...categories].map(([name, list]) => ({ name, sections: list }));
}

/** What the form sends: only what differs, so a number edited elsewhere meanwhile is not put back. */
export function changeOf(
  item: FeatureListItem,
  group: string,
  numbers: Record<string, string>,
): FeatureChange | string {
  const limits: Record<string, number | null> = {};
  for (const [plan, before] of Object.entries(item.limits ?? {})) {
    const text = (numbers[plan] ?? "").trim();
    if (text !== "" && !/^\d{1,6}$/.test(text)) return "A number is a whole number, 0 or more. Empty means no limit.";
    const count = text === "" ? null : Number(text);
    if (count !== before) limits[plan] = count;
  }
  return { ...(item.movable && { group }), ...(Object.keys(limits).length > 0 && { limits }) };
}

/** The plans that have it now and will not after the move. */
export function losers(item: FeatureListItem, group: string, { plans }: FeatureListResponse): string[] {
  const from = plans.findIndex(({ name }) => name === group);
  return plans.filter(({ name }, index) => item.plans[name] && (from < 0 || index < from)).map(({ label }) => label);
}
