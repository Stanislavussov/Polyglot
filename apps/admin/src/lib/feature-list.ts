import type { FeatureAnswer, FeatureChange, FeatureListItem, FeatureListResponse } from "./api";
import { featureEntries, found } from "./search";

export const EVERYTHING = "All";
export const SWITCHED_OFF = "Off";

const inGroup = (item: FeatureListItem, group: string): boolean =>
  group === EVERYTHING || (group === SWITCHED_OFF ? !item.on : item.group.label === group);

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

/** The filter's choices: everything, what is off, then each plan, then the roles, with how many features start there. */
export function groupsOf({ plans, sections }: FeatureListResponse): { name: string; count: number }[] {
  const rows = sections.flatMap(({ items }) => rowsOf(items));
  const names = new Set([...plans.map(({ label }) => label), ...rows.map(({ item }) => item.group.label)]);
  return [EVERYTHING, SWITCHED_OFF, ...names].map((name) => ({
    name,
    count: rows.filter(({ item }) => inGroup(item, name)).length,
  }));
}

/** Categories with their sections; what the filter and the typed words leave empty is not shown. */
export function sectionsOf({ sections }: FeatureListResponse, group: string, query = "") {
  const named = query.trim() ? new Set(found(featureEntries({ sections }), query).map(({ name }) => name)) : null;
  const categories = new Map<string, { name: string; rows: FeatureRow[] }[]>();
  for (const { category, name, items } of sections) {
    const rows = rowsOf(items).filter(({ item }) => inGroup(item, group) && (!named || named.has(item.name)));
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

export function offWarning(item: FeatureListItem): string {
  const signIn = item.id === "google" || item.id === "passkey";
  return signIn
    ? "Whoever has no other way to sign in cannot come back until it is on again. The website follows within a minute."
    : "Nobody will have it, those who paid and admins included. The website and the bot follow within a minute.";
}
