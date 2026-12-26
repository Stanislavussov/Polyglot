import type { AudienceGroup, FeatureChannel, ProductEvent } from "@polyglot/core";
import { and, eq, exists, gte, inArray, isNull, lt, not, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb } from "../connection.js";
import { aiRequestLatencies, productEvents, testAccounts, users } from "../schema.js";

/** AI calls made outside any known feature, and all calls from before features were recorded. */
export const UNATTRIBUTED = "unattributed";

export interface FeatureStatsFilter {
  days: number;
  /** Ends the period this many days ago instead of now. */
  endedDaysAgo?: number;
  channel?: FeatureChannel;
  plan?: string;
  /** Admins, testers and test accounts: a small product's numbers are mostly theirs. */
  includeTeam?: boolean;
}

/** What one slice was used for and what its AI calls cost; `key` is a feature, a day, a channel, a plan or a model. */
export interface FeatureStatsRow {
  key: string;
  uses: number;
  users: number;
  /** People who used it on two days or more. */
  returningUsers: number;
  aiCalls: number;
  aiFailed: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Spoken words: the provider names no price for them, so they are missing from `costUsd`. */
  unpricedCalls: number;
  avgDurationMs: number | null;
}

export const emptyFeatureStats = (key: string): FeatureStatsRow => ({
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
});

/** One feature, or the whole product, from every side. */
export interface FeatureStatsSlices {
  total: FeatureStatsRow;
  /** The same number of days before; null when they were not recorded in full. */
  previous: FeatureStatsRow | null;
  byDay: FeatureStatsRow[];
  byChannel: FeatureStatsRow[];
  byPlan: FeatureStatsRow[];
  byModel: FeatureStatsRow[];
  /** The most active people and the most expensive ones; `key` is a name. */
  byPerson: FeatureStatsRow[];
}

export interface FeatureStatsOverview extends FeatureStatsSlices {
  features: FeatureStatsRow[];
}

/** One person and what they spent, feature by feature. */
export interface PersonSpending {
  /** null: calls and uses tied to no account (kids mode, a deleted account, work of our own). */
  person: {
    id: number;
    username: string | null;
    telegramId: number | null;
    audienceGroup: AudienceGroup;
    subscriptionPlan: string;
  } | null;
  features: FeatureStatsRow[];
}

const TOP_PEOPLE = 15;

const USE_EVENTS: ProductEvent[] = ["feature.run", "practice.started"];

// `context` is `<channel>.<feature>`, without a prefix on the website (see `featureContext` in core).
const NOBODY = "nobody";
const USE = {
  total: sql<string>`'total'::text`,
  person: sql<string>`coalesce(${productEvents.userId}::text, ${sql.raw(`'${NOBODY}'`)})`,
  feature: sql<string>`regexp_replace(${productEvents.context}, '^(bot|extension|background)[.]', '')`,
  channel: sql<string>`coalesce(substring(${productEvents.context} from '^(bot|extension|background)[.]'), 'web')`,
  plan: sql<string>`coalesce(${productEvents.plan}, '—')`,
  day: sql<string>`to_char(${productEvents.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
};

const CALL = {
  total: sql<string>`'total'::text`,
  person: sql<string>`coalesce(${aiRequestLatencies.userId}::text, ${sql.raw(`'${NOBODY}'`)})`,
  feature: sql<string>`coalesce(${aiRequestLatencies.feature}, ${sql.raw(`'${UNATTRIBUTED}'`)})`,
  channel: sql<string>`coalesce(${aiRequestLatencies.channel}, '—')`,
  plan: sql<string>`coalesce(${aiRequestLatencies.plan}, '—')`,
  day: sql<string>`to_char(${aiRequestLatencies.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
  model: sql<string>`${aiRequestLatencies.modelId}`,
};

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

function inPeriod(column: PgColumn, { days, endedDaysAgo = 0 }: FeatureStatsFilter): SQL | undefined {
  return and(
    gte(column, daysAgo(endedDaysAgo + days)),
    endedDaysAgo > 0 ? lt(column, daysAgo(endedDaysAgo)) : undefined,
  );
}

/** A row with no user stays in: kids mode names nobody, and a deleted learner was still a learner. */
function learnersOnly(userId: typeof productEvents.userId | typeof aiRequestLatencies.userId): SQL | undefined {
  const db = getDb();
  const team = db
    .select({ one: sql`1` })
    .from(users)
    .where(and(eq(users.id, userId), not(eq(users.audienceGroup, "product"))));
  const test = db.select({ one: sql`1` }).from(testAccounts).where(eq(testAccounts.userId, userId));
  return or(isNull(userId), and(not(exists(team)), not(exists(test))));
}

interface UseRow {
  key: string;
  uses: number;
  users: number;
  returningUsers: number;
}

async function useRows(key: SQL<string>, filter: FeatureStatsFilter, feature?: string): Promise<UseRow[]> {
  const db = getDb();
  const perPerson = db
    .select({
      key: key.as("key"),
      userId: productEvents.userId,
      uses: sql<number>`count(*)`.as("uses"),
      days: sql<number>`count(distinct ${USE.day})`.as("days"),
    })
    .from(productEvents)
    .where(
      and(
        inArray(productEvents.event, USE_EVENTS),
        inPeriod(productEvents.createdAt, filter),
        filter.channel && eq(USE.channel, filter.channel),
        filter.plan ? eq(productEvents.plan, filter.plan) : undefined,
        filter.includeTeam ? undefined : learnersOnly(productEvents.userId),
        feature === undefined ? undefined : eq(USE.feature, feature),
      ),
    )
    .groupBy(sql`1`, productEvents.userId)
    .as("per_person");
  return db
    .select({
      key: perPerson.key,
      uses: sql<number>`sum(${perPerson.uses})::int`,
      users: sql<number>`count(${perPerson.userId})::int`,
      returningUsers: sql<number>`(count(${perPerson.userId}) filter (where ${perPerson.days} > 1))::int`,
    })
    .from(perPerson)
    .groupBy(perPerson.key);
}

async function callRows(key: SQL<string>, filter: FeatureStatsFilter, feature?: string) {
  return getDb()
    .select({
      key,
      aiCalls: sql<number>`count(*)::int`,
      aiFailed: sql<number>`(count(*) filter (where not ${aiRequestLatencies.success}))::int`,
      // Summed as bigint, which the driver hands over as text; a double holds any real total exactly.
      inputTokens: sql<number>`coalesce(sum(${aiRequestLatencies.inputTokens}), 0)::float8`,
      outputTokens: sql<number>`coalesce(sum(${aiRequestLatencies.outputTokens}), 0)::float8`,
      costUsd: sql<number>`coalesce(sum(${aiRequestLatencies.costUsd}::float8), 0)::float8`,
      unpricedCalls: sql<number>`(count(*) filter (where ${aiRequestLatencies.requestKind} = 'speech' and ${aiRequestLatencies.success}))::int`,
      avgDurationMs: sql<number>`round(avg(${aiRequestLatencies.durationMs}))::int`,
    })
    .from(aiRequestLatencies)
    .where(
      and(
        inPeriod(aiRequestLatencies.createdAt, filter),
        filter.channel ? eq(aiRequestLatencies.channel, filter.channel) : undefined,
        filter.plan ? eq(aiRequestLatencies.plan, filter.plan) : undefined,
        filter.includeTeam ? undefined : learnersOnly(aiRequestLatencies.userId),
        feature === undefined ? undefined : eq(CALL.feature, feature),
      ),
    )
    .groupBy(sql`1`);
}

/** One row per key that has either side: a game may call no AI, and a notification is nobody's use. */
function join(uses: UseRow[], calls: Awaited<ReturnType<typeof callRows>>): FeatureStatsRow[] {
  const usesOf = new Map(uses.map((row) => [row.key, row]));
  const callsOf = new Map(calls.map((row) => [row.key, row]));
  return [...new Set([...usesOf.keys(), ...callsOf.keys()])].map((key) => {
    return { ...emptyFeatureStats(key), ...usesOf.get(key), ...callsOf.get(key) };
  });
}

const tokens = (row: FeatureStatsRow) => row.inputTokens + row.outputTokens;

async function topPeople(rows: FeatureStatsRow[]): Promise<FeatureStatsRow[]> {
  const people = rows.filter((row) => row.key !== NOBODY);
  const byUses = [...people].sort((a, b) => b.uses - a.uses).slice(0, TOP_PEOPLE);
  const byTokens = [...people].sort((a, b) => tokens(b) - tokens(a)).slice(0, TOP_PEOPLE);
  const top = [...new Set([...byUses, ...byTokens])];
  if (top.length === 0) return [];
  const names = await getDb()
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(
      inArray(
        users.id,
        top.map((row) => Number(row.key)),
      ),
    );
  const nameOf = new Map(names.map((row) => [String(row.id), row.username]));
  // The number stays next to the name: two people may share one, and many have none.
  return top.map((row) => ({ ...row, key: [nameOf.get(row.key), `#${row.key}`].filter(Boolean).join(" ") }));
}

const personAndFeature = ({ person, feature }: Record<"person" | "feature", SQL<string>>) =>
  sql<string>`${person} || ':' || ${feature}`;

async function spendingByPerson(filter: FeatureStatsFilter): Promise<PersonSpending[]> {
  const rows = join(
    ...(await Promise.all([useRows(personAndFeature(USE), filter), callRows(personAndFeature(CALL), filter)])),
  );
  const byPerson = new Map<string, FeatureStatsRow[]>();
  for (const row of rows) {
    const [person = NOBODY, feature = UNATTRIBUTED] = row.key.split(":");
    byPerson.set(person, [...(byPerson.get(person) ?? []), { ...row, key: feature }]);
  }
  const ids = [...byPerson.keys()].filter((key) => key !== NOBODY).map(Number);
  const people = await getDb()
    .select({
      id: users.id,
      username: users.username,
      telegramId: users.telegramId,
      audienceGroup: users.audienceGroup,
      subscriptionPlan: users.subscriptionPlan,
    })
    .from(users)
    .where(inArray(users.id, ids));
  const personOf = new Map(people.map((person) => [String(person.id), person]));
  return [...byPerson].map(([key, features]) => ({ person: personOf.get(key) ?? null, features }));
}

/** A period only half recorded would make every change look like growth. */
async function previousTotal(filter: FeatureStatsFilter, feature?: string): Promise<FeatureStatsRow | null> {
  const recordedBefore = await getDb()
    .select({ id: productEvents.id })
    .from(productEvents)
    .where(and(eq(productEvents.event, "feature.run"), lt(productEvents.createdAt, daysAgo(2 * filter.days))))
    .limit(1);
  if (recordedBefore.length === 0) return null;
  const before = { ...filter, endedDaysAgo: filter.days };
  const [uses, calls] = await Promise.all([useRows(USE.total, before, feature), callRows(CALL.total, before, feature)]);
  return join(uses, calls)[0] ?? emptyFeatureStats("total");
}

async function slices(filter: FeatureStatsFilter, feature?: string): Promise<FeatureStatsSlices> {
  const slice = async (name: Exclude<keyof typeof USE, "feature">) => {
    const [uses, calls] = await Promise.all([
      useRows(USE[name], filter, feature),
      callRows(CALL[name], filter, feature),
    ]);
    return join(uses, calls);
  };
  const [[total], byDay, byChannel, byPlan, models, people, previous] = await Promise.all([
    slice("total"),
    slice("day"),
    slice("channel"),
    slice("plan"),
    callRows(CALL.model, filter, feature),
    slice("person"),
    previousTotal(filter, feature),
  ]);
  return {
    total: total ?? emptyFeatureStats("total"),
    previous,
    byDay: byDay.sort((a, b) => a.key.localeCompare(b.key)),
    byChannel,
    byPlan,
    byModel: join([], models),
    byPerson: await topPeople(people),
  };
}

/** Uses next to AI spending, feature by feature: what each one is worth to learners and what it costs. */
export const featureStatsRepository = {
  async overview(filter: FeatureStatsFilter): Promise<FeatureStatsOverview> {
    const [uses, calls, whole] = await Promise.all([
      useRows(USE.feature, filter),
      callRows(CALL.feature, filter),
      slices(filter),
    ]);
    return { features: join(uses, calls), ...whole };
  },

  /** Everybody who used something or cost something in the period. */
  byPerson: spendingByPerson,

  detail: (feature: string, filter: FeatureStatsFilter): Promise<FeatureStatsSlices> => slices(filter, feature),
};
