import type { FeatureStatsRow, LimitUse, PersonSpending } from "./api";
import { costText, featureName, whole } from "./feature-table";

type Person = NonNullable<PersonSpending["person"]>;

/** The number stays with the name: two people may share one, and many have none. */
export function personName(person: Pick<Person, "id" | "username" | "telegramId"> | null): string {
  if (!person) return "No account";
  const name = person.username || (person.telegramId ? `Telegram ${person.telegramId}` : "");
  return `${name} #${person.id}`.trim();
}

const SUMMED = ["uses", "aiCalls", "aiFailed", "inputTokens", "outputTokens", "costUsd", "unpricedCalls"] as const;

function sum(key: string, rows: FeatureStatsRow[]): FeatureStatsRow {
  const total: FeatureStatsRow = {
    key,
    uses: 0,
    users: 0,
    returningUsers: 0,
    aiCalls: 0,
    aiFailed: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    unpricedCalls: 0,
    avgDurationMs: null,
  };
  for (const row of rows) for (const field of SUMMED) total[field] += row[field];
  return total;
}

export type PeopleOrder = "cost" | "uses";

export interface PersonRow {
  id: string;
  person: PersonSpending["person"];
  total: FeatureStatsRow;
  /** Of everything spent in the period; null when nothing was. */
  share: number | null;
  /** Next to the most expensive person, 0 to 1. */
  bar: number;
  /** What the most went on, most first. */
  mainly: string;
  features: FeatureStatsRow[];
}

const MAINLY = 3;

function mainly(features: FeatureStatsRow[], order: PeopleOrder): string {
  const paid = features.filter((row) => row.costUsd > 0 || row.unpricedCalls > 0);
  const byCost = order === "cost" && paid.length > 0;
  const sorted = byCost
    ? paid.sort((a, b) => b.costUsd - a.costUsd)
    : features.filter((row) => row.uses > 0).sort((a, b) => b.uses - a.uses);
  const named = sorted
    .slice(0, MAINLY)
    .map((row) => `${featureName(row.key)} ${byCost ? costText(row) : `× ${whole(row.uses)}`}`);
  const rest = sorted.length - named.length;
  return [...named, ...(rest > 0 ? [`${rest} more`] : [])].join(" · ");
}

export function comparePeople(people: PersonSpending[], order: PeopleOrder) {
  const total = sum(
    "total",
    people.flatMap(({ features }) => features),
  );
  const rows = people.map(({ person, features }) => ({ person, features, total: sum("person", features) }));
  const most = Math.max(0, ...rows.map((row) => row.total.costUsd));
  const value = ({ costUsd, uses }: FeatureStatsRow) => (order === "cost" ? [costUsd, uses] : [uses, costUsd]);
  const sorted = rows.sort((a, b) => {
    const [x, y] = [value(a.total), value(b.total)];
    return y[0] - x[0] || y[1] - x[1];
  });
  return {
    total,
    rows: sorted.map(
      ({ person, features, total: own }): PersonRow => ({
        id: person ? String(person.id) : "nobody",
        person,
        total: own,
        share: total.costUsd > 0 ? own.costUsd / total.costUsd : null,
        bar: most > 0 ? own.costUsd / most : 0,
        mainly: mainly(features, order),
        features,
      }),
    ),
  };
}

const LIMIT_NAMES: Record<string, string> = {
  translation: "Month's credits (translations and other AI)",
  credits: "Day's credits (all AI together)",
  extension: "Browser extension",
  talk: "Live talk (minutes)",
};
const PER = { day: "today", month: "this month", lifetime: "in all" } as const;
/** From here on a counter is worth noticing before the person writes to support. */
const NEARLY = 0.8;

export interface LimitLine {
  id: string;
  name: string;
  text: string;
  /** 0 to 1; null = no limit to fill. */
  bar: number | null;
  state: "ok" | "nearly" | "spent";
}

function limitLine({ id, used, limit, per }: LimitUse): LimitLine {
  const filled = limit === null ? null : Math.min(1, limit > 0 ? used / limit : 1);
  const state = filled === null || filled < NEARLY ? "ok" : filled < 1 ? "nearly" : "spent";
  const note = { ok: "", nearly: " · nearly used up", spent: " · used up" }[state];
  return {
    id,
    name: LIMIT_NAMES[id] ?? featureName(id),
    text: `${whole(used)} ${limit === null ? "used, no limit," : `of ${whole(limit)}`} ${PER[per]}${note}`,
    bar: filled,
    state,
  };
}

/** The counters a person has, the fullest first; what they cannot open is only named. */
export function limitLines(limits: LimitUse[]): { lines: LimitLine[]; closed: string[] } {
  return {
    lines: limits
      .filter(({ included }) => included)
      .map(limitLine)
      .sort((a, b) => (b.bar ?? 0) - (a.bar ?? 0)),
    closed: limits.filter(({ included }) => !included).map(({ id }) => LIMIT_NAMES[id] ?? featureName(id)),
  };
}
