import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installErrorHandler } from "../error-handler.js";

const mocks = vi.hoisted(() => {
  const getUserRequestCountsByDay = vi.fn(() =>
    Promise.resolve([
      {
        userId: 123,
        username: "alice",
        telegramId: 12345678,
        subscriptionPlan: "free",
        day: "2026-06-22",
        count: 5,
      },
      {
        userId: 123,
        username: "alice",
        telegramId: 12345678,
        subscriptionPlan: "free",
        day: "2026-06-21",
        count: 3,
      },
    ]),
  );
  const listRecentDictionaryLookups = vi.fn(() =>
    Promise.resolve({
      logs: [
        {
          id: 1,
          lookupInput: "RAN",
          normalizedInput: "ran",
          langCode: "en",
          matched: true,
          matchCount: 1,
          matchedWord: "run",
          matchType: "known_form",
          matchedPos: "verb",
          matchedGlosses: ["move quickly"],
          error: null,
          createdAt: new Date("2026-06-25T12:00:00Z"),
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
    }),
  );
  const getDictionaryLookupSummary = vi.fn(() =>
    Promise.resolve({
      totalLookups: 10,
      matchedLookups: 7,
      failedLookups: 1,
      matchRate: 0.7,
    }),
  );

  const getOnboardingFunnel = vi.fn(() =>
    Promise.resolve([
      { step: 1, onboarded: false, count: 12 },
      { step: 3, onboarded: false, count: 4 },
      { step: 4, onboarded: true, count: 7 },
    ]),
  );

  const getSegmentSummaryByDay = vi.fn(() => Promise.resolve([]));
  const getSegmentSummaryByModel = vi.fn(() => Promise.resolve([]));
  const getLanguageDetectionByDay = vi.fn(() => Promise.resolve([]));
  const getLanguageDetectionByOutcome = vi.fn(() => Promise.resolve([]));

  const featureOverview = vi.fn(() => Promise.resolve({ features: [{ key: "translation", uses: 4 }], byDay: [] }));
  const featureDetail = vi.fn(() => Promise.resolve({ byDay: [] }));

  const peopleSpending = vi.fn(() => Promise.resolve([{ person: { id: 7 }, features: [] }]));
  const findUser = vi.fn((id: number) =>
    Promise.resolve(id === 7 ? { id, audienceGroup: "product", subscriptionPlan: "free" } : null),
  );

  return {
    peopleSpending,
    findUser,
    featureOverview,
    featureDetail,
    getOnboardingFunnel,
    getUserRequestCountsByDay,
    getDictionaryLookupSummary,
    listRecentDictionaryLookups,
    getSegmentSummaryByDay,
    getSegmentSummaryByModel,
    getLanguageDetectionByDay,
    getLanguageDetectionByOutcome,
  };
});

vi.mock("@polyglot/adapter-db", () => ({
  DEFAULT_RETENTION_DAYS: 90,
  emptyFeatureStats: (key: string) => ({ key, uses: 0 }),
  featureStatsRepository: {
    overview: mocks.featureOverview,
    detail: mocks.featureDetail,
    byPerson: mocks.peopleSpending,
  },
  dictionaryLookupLogRepository: {
    getSummary: mocks.getDictionaryLookupSummary,
    listRecent: mocks.listRecentDictionaryLookups,
  },
  userRequestCountRepository: {
    getUserRequestCountsByDay: mocks.getUserRequestCountsByDay,
  },
  requestTimingRepository: {
    getSegmentSummaryByDay: mocks.getSegmentSummaryByDay,
    getSegmentSummaryByModel: mocks.getSegmentSummaryByModel,
  },
  languageDetectionRepository: {
    getSummaryByDay: mocks.getLanguageDetectionByDay,
    getSummaryByOutcome: mocks.getLanguageDetectionByOutcome,
  },
  userRepository: {
    getOnboardingFunnel: mocks.getOnboardingFunnel,
    findById: mocks.findUser,
  },
}));

const { statsRoutes } = await import("./stats.js");

async function buildApp() {
  const app = Fastify();
  app.decorateRequest("jwtVerify", async () => undefined);
  installErrorHandler(app);
  await app.register(statsRoutes);
  return app;
}

describe("statsRoutes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-25T15:30:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("returns user request counts with the contract shape", async () => {
    const app = await buildApp();

    const response = await app.inject({
      method: "GET",
      url: "/stats/user-request-counts",
    });

    expect(response.statusCode).toBe(200);
    const json = response.json();
    expect(json.days).toHaveLength(30);
    expect(json.days[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(json.users).toHaveLength(1);
    expect(json.users[0]).toMatchObject({
      userId: 123,
      username: "alice",
      telegramId: 12345678,
      subscriptionPlan: "free",
      total: 8,
      counts: { "2026-06-22": 5, "2026-06-21": 3 },
    });
    await app.close();
  });

  it("lists every feature once, the untouched ones with zeros, and leaves the team out unless asked", async () => {
    const app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/stats/features" });

    const keys = response.json().features.map((row: { key: string }) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(response.json().features).toContainEqual({ key: "translation", uses: 4 });
    expect(response.json().features).toContainEqual({ key: "photo", uses: 0 });
    expect(mocks.featureOverview).toHaveBeenCalledWith({ days: 30, includeTeam: false });
    await app.close();
  });

  it("passes the filters to one feature, and refuses a period longer than the data is kept", async () => {
    const app = await buildApp();
    await app.inject({ method: "GET", url: "/stats/features/photo?days=7&channel=web&plan=free&team=1" });
    expect(mocks.featureDetail).toHaveBeenCalledWith("photo", {
      days: 7,
      channel: "web",
      plan: "free",
      includeTeam: true,
    });
    const tooLong = await app.inject({ method: "GET", url: "/stats/features?days=365" });
    expect(tooLong.statusCode).toBe(400);
    await app.close();
  });

  it("lists people for the period asked, the team only when asked for", async () => {
    const app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/stats/people?days=1&team=1" });
    expect(response.json()).toEqual([{ person: { id: 7 }, features: [] }]);
    expect(mocks.peopleSpending).toHaveBeenCalledWith({ days: 1, includeTeam: true });
    await app.close();
  });

  it("answers for the limits of a real person only", async () => {
    const app = await buildApp();
    const status = async (id: string) => (await app.inject({ url: `/stats/people/${id}/limits` })).statusCode;
    expect(await status("8")).toBe(404);
    expect(await status("everyone")).toBe(400);
    await app.close();
  });

  it("respects the days query parameter", async () => {
    const app = await buildApp();

    const response = await app.inject({
      method: "GET",
      url: "/stats/user-request-counts?days=7",
    });

    expect(response.statusCode).toBe(200);
    expect(mocks.getUserRequestCountsByDay).toHaveBeenCalledWith(7);
    expect(response.json().days).toHaveLength(7);
    await app.close();
  });

  it("defaults to 30 days when days is omitted", async () => {
    const app = await buildApp();

    const response = await app.inject({
      method: "GET",
      url: "/stats/user-request-counts",
    });

    expect(response.statusCode).toBe(200);
    expect(mocks.getUserRequestCountsByDay).toHaveBeenCalledWith(30);
    await app.close();
  });

  it("returns dictionary lookup logs with summary", async () => {
    const app = await buildApp();

    const response = await app.inject({
      method: "GET",
      url: "/stats/dictionary-lookups?page=2&limit=25&days=14",
    });

    expect(response.statusCode).toBe(200);
    expect(mocks.listRecentDictionaryLookups).toHaveBeenCalledWith(2, 25);
    expect(mocks.getDictionaryLookupSummary).toHaveBeenCalledWith(14);
    expect(response.json()).toMatchObject({
      logs: [
        {
          id: 1,
          lookupInput: "RAN",
          normalizedInput: "ran",
          langCode: "en",
          matched: true,
          matchCount: 1,
          matchedWord: "run",
          matchType: "known_form",
          matchedPos: "verb",
          matchedGlosses: ["move quickly"],
          error: null,
          createdAt: "2026-06-25T12:00:00.000Z",
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
      summary: {
        totalLookups: 10,
        matchedLookups: 7,
        failedLookups: 1,
        matchRate: 0.7,
      },
    });
    await app.close();
  });

  it("does not include rows from the calendar day before the visible window", async () => {
    mocks.getUserRequestCountsByDay.mockResolvedValueOnce([
      {
        userId: 123,
        username: "alice",
        telegramId: 12345678,
        subscriptionPlan: "free",
        day: "2026-06-25",
        count: 2,
      },
      {
        userId: 123,
        username: "alice",
        telegramId: 12345678,
        subscriptionPlan: "free",
        day: "2026-06-24",
        count: 3,
      },
      {
        userId: 123,
        username: "alice",
        telegramId: 12345678,
        subscriptionPlan: "free",
        day: "2026-06-23",
        count: 99,
      },
    ]);
    const app = await buildApp();

    const response = await app.inject({
      method: "GET",
      url: "/stats/user-request-counts?days=2",
    });

    expect(response.statusCode).toBe(200);
    const json = response.json();
    expect(json.days).toEqual(["2026-06-25", "2026-06-24"]);
    expect(json.users[0].total).toBe(5);
    expect(json.users[0].counts).toEqual({ "2026-06-25": 2, "2026-06-24": 3 });
    await app.close();
  });

  it("clamps an oversized days window on request-timings", async () => {
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/stats/request-timings?days=999" });

    expect(response.statusCode).toBe(200);
    expect(mocks.getSegmentSummaryByDay).toHaveBeenCalledWith(90);
    expect(mocks.getSegmentSummaryByModel).toHaveBeenCalledWith(90);
    await app.close();
  });

  it("rejects a non-numeric days window with 400 (not 500)", async () => {
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/stats/request-timings?days=abc" });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "Invalid request parameters" });
    expect(mocks.getSegmentSummaryByDay).not.toHaveBeenCalled();
    await app.close();
  });

  it("serves the onboarding funnel grouped by step and completion (Task 72)", async () => {
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/stats/onboarding-funnel" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { step: 1, onboarded: false, count: 12 },
      { step: 3, onboarded: false, count: 4 },
      { step: 4, onboarded: true, count: 7 },
    ]);
    await app.close();
  });

  it("returns an empty onboarding funnel when there are no users", async () => {
    mocks.getOnboardingFunnel.mockResolvedValueOnce([]);
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/stats/onboarding-funnel" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
    await app.close();
  });

  it("defaults the language-detection window to 7 days", async () => {
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/stats/language-detection" });

    expect(response.statusCode).toBe(200);
    expect(mocks.getLanguageDetectionByDay).toHaveBeenCalledWith(7);
    await app.close();
  });
});
