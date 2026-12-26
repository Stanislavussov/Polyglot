import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./i18n", async () => {
  const { ref } = await import("vue");
  return {
    lang: ref("en-GB"),
    t: (key: string, params: Record<string, string>) => `${key} ${Object.values(params)[0]}`,
  };
});
const { offerDeadline } = await import("./welcome-offer");

// Local times without a zone: the deadline is read by the clock on the learner's wall.
const at = (time: string) => new Date(time);

describe("offerDeadline", () => {
  beforeEach(() => vi.stubEnv("TZ", "Europe/Prague"));
  afterEach(() => vi.unstubAllEnvs());

  it("says the last minute of today, not the midnight of tomorrow", () => {
    expect(offerDeadline(at("2026-12-27T00:00").toISOString(), at("2026-12-26T18:00"))).toBe("web.offer.today 23:59");
  });

  it("names the day when a late evening moved the end past midnight", () => {
    const text = offerDeadline(at("2026-12-27T01:30").toISOString(), at("2026-12-26T23:30"));
    expect(text).toMatch(/^web\.offer\.until 27 December.*01:29$/);
  });
});
