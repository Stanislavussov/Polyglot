import { describe, expect, it } from "vitest";
import type { FeatureStatsRow } from "./api";
import { FEATURE_COLUMNS, fillDays, money, sortRows, topFeatures } from "./feature-table";

const row = (key: string, part: Partial<FeatureStatsRow> = {}): FeatureStatsRow => ({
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
  ...part,
});
const cell = (key: string, of: FeatureStatsRow) => FEATURE_COLUMNS.find((column) => column.key === key)?.text(of);

describe("the features table", () => {
  it("divides by uses, and has no price per use for a feature nobody used", () => {
    expect(cell("tokensPerUse", row("a", { uses: 4, inputTokens: 300, outputTokens: 100 }))).toBe("100");
    expect(cell("costPerUse", row("a", { costUsd: 1 }))).toBe("—");
  });

  it("never calls spoken words free: their price is not known", () => {
    expect(cell("cost", row("a", { unpricedCalls: 2 }))).toBe("not known");
    expect(cell("cost", row("a", { unpricedCalls: 2, costUsd: 1.5 }))).toBe("≥ $1.50");
  });

  it.each([
    [0, "$0"],
    [12.345, "$12.35"],
    [0.0421, "$0.04"],
    [0.00421, "$0.0042"],
    [0.000053, "$0.000053"],
    [0.00000005, "< $0.000001"],
  ])("shows %d as %s", (value, text) => expect(money(value)).toBe(text));

  it("keeps rows without a value last in both directions", () => {
    const perUse = FEATURE_COLUMNS.find((column) => column.key === "costPerUse");
    if (!perUse) throw new Error("no such column");
    const rows = [row("none"), row("cheap", { uses: 1, costUsd: 1 }), row("dear", { uses: 1, costUsd: 2 })];
    expect(sortRows(rows, perUse, true).map(({ key }) => key)).toEqual(["dear", "cheap", "none"]);
    expect(sortRows(rows, perUse, false).map(({ key }) => key)).toEqual(["cheap", "dear", "none"]);
  });

  it("ranks only features that have something to show", () => {
    const rows = [row("snake", { uses: 1 }), row("feed"), row("translation", { uses: 3 }), row("photo", { uses: 2 })];
    expect(topFeatures(rows, "uses", 2)).toEqual([
      { label: "Translation", value: 3 },
      { label: "Words from a photo", value: 2 },
    ]);
  });

  it("shows every day of the period", () => {
    const filled = fillDays([row("2026-01-02")], 3, new Date("2026-01-03T12:00:00Z"));
    expect(filled.map(({ day, row: found }) => [day, found !== undefined])).toEqual([
      ["2026-01-01", false],
      ["2026-01-02", true],
      ["2026-01-03", false],
    ]);
  });
});
