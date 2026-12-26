import { describe, expect, it } from "vitest";
import type { FeatureStatsRow, LimitUse, PersonSpending } from "./api";
import { comparePeople, limitLines, personName } from "./people-spending";

const row = (key: string, part: Partial<FeatureStatsRow> = {}): FeatureStatsRow => ({
  key,
  uses: 0,
  users: 1,
  returningUsers: 0,
  aiCalls: 0,
  aiFailed: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  unpricedCalls: 0,
  avgDurationMs: null,
  ...part,
});

const person = (id: number, username: string | null = null): PersonSpending["person"] => ({
  id,
  username,
  telegramId: null,
  audienceGroup: "product",
  subscriptionPlan: "free",
});

describe("comparePeople", () => {
  const spent = (costUsd: number, uses = 1) => ({ uses, aiCalls: 1, costUsd });
  const people: PersonSpending[] = [
    { person: person(1, "ann"), features: [row("snake", { uses: 40 }), row("translation", spent(0.1, 5))] },
    { person: person(2, "bob"), features: [row("mentor", spent(0.2)), row("translation", spent(0.1))] },
    { person: null, features: [row("unattributed", spent(0.4, 0))] },
  ];

  it("puts the most expensive first, with their share and what it went on", () => {
    const { total, rows } = comparePeople(people, "cost");

    expect(total.costUsd).toBeCloseTo(0.8);
    expect(rows.map(({ id }) => id)).toEqual(["nobody", "2", "1"]);
    expect(rows[1]?.share).toBeCloseTo(0.375);
    expect(rows[1]?.bar).toBeCloseTo(0.75);
    expect(rows[1]?.mainly).toBe("Mentor $0.20 · Translation $0.10");
  });

  it("puts the most active first, by what they do most", () => {
    const [first] = comparePeople(people, "uses").rows;
    expect([first?.id, first?.mainly]).toEqual(["1", "Game: snake × 40 · Translation × 5"]);
  });

  it("names only the main things, and says when nothing cost money", () => {
    const many = ["mentor", "translation", "photo", "videos"].map((key) => row(key, spent(0.1)));
    expect(comparePeople([{ person: person(1), features: many }], "cost").rows[0]?.mainly).toMatch(/ · 1 more$/);

    const free = comparePeople([{ person: person(1), features: [row("snake", { uses: 2 })] }], "cost");
    expect(free.rows[0]).toMatchObject({ share: null, bar: 0, mainly: "Game: snake × 2" });
  });
});

describe("limitLines", () => {
  const limit = (id: string, part: Partial<LimitUse>): LimitUse => ({
    id,
    used: 0,
    limit: 10,
    included: true,
    per: "day",
    ...part,
  });

  it("puts the fullest first and says what is nearly or fully used up", () => {
    const { lines, closed } = limitLines([
      limit("translation", { used: 5, limit: null, per: "month" }),
      limit("photo", { used: 8 }),
      limit("mentor", { used: 12 }),
      limit("grammar", { used: 1 }),
      limit("talk", { included: false }),
    ]);

    expect(lines.map(({ name, text }) => `${name}: ${text}`)).toEqual([
      "Mentor: 12 of 10 today · used up",
      "Words from a photo: 8 of 10 today · nearly used up",
      "Grammar check: 1 of 10 today",
      "Month's credits (translations and other AI): 5 used, no limit, this month",
    ]);
    expect(closed).toEqual(["Live talk (minutes)"]);
  });
});

describe("personName", () => {
  it("always tells one person from another", () => {
    expect(personName({ id: 3, username: "ann", telegramId: 5 })).toBe("ann #3");
    expect(personName({ id: 3, username: null, telegramId: 5 })).toBe("Telegram 5 #3");
    expect(personName({ id: 3, username: null, telegramId: null })).toBe("#3");
    expect(personName(null)).toBe("No account");
  });
});
