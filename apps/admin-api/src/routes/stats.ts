import {
  aiRequestLatencyRepository,
  conversationRepository,
  DEFAULT_RETENTION_DAYS,
  dictionaryLookupLogRepository,
  emptyFeatureStats,
  featureStatsRepository,
  languageDetectionRepository,
  PRODUCT_EVENT_RETENTION_DAYS,
  planFeatureAccessRepository,
  practiceStatsRepository,
  productEventRepository,
  promoRepository,
  requestTimingRepository,
  settingsAdapter,
  statsRepository,
  subscriptionRepository,
  testAccountRepository,
  translationRequestRepository,
  userRepository,
  userRequestCountRepository,
  videoVocabularyRepository,
} from "@polyglot/adapter-db";
import {
  createFeatureAccess,
  FEATURE_CHANNELS,
  type LimitUseDeps,
  PRODUCT_FEATURES,
  readLimitUse,
  SettingsService,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

const practiceQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

const featureQuerySchema = z.object({
  // Both sides of the comparison, uses and AI calls, are kept for 90 days.
  days: z.coerce.number().int().min(1).max(DEFAULT_RETENTION_DAYS).default(30),
  channel: z.enum(FEATURE_CHANNELS).optional(),
  plan: z.string().max(32).optional(),
  team: z.enum(["0", "1"]).default("0"),
});

function featureFilter(query: unknown) {
  const { team, ...filter } = featureQuerySchema.parse(query);
  return { ...filter, includeTeam: team === "1" };
}

const personParamsSchema = z.object({ id: z.coerce.number().int().positive() });

/** Made per request: the settings service remembers what it read, and a limit changed a minute ago must show. */
function limitDeps(): LimitUseDeps {
  const settings = new SettingsService(settingsAdapter);
  return {
    settings,
    userRepository,
    translationRequestRepository,
    subscriptionRepository,
    videoVocabularyRepository,
    conversationRepository,
    promoRepository,
    featureAccess: createFeatureAccess({
      settings,
      planFeatureAccess: planFeatureAccessRepository,
      grants: promoRepository,
      testAccounts: testAccountRepository,
    }),
  };
}

const daysQuerySchema = z.object({
  // Non-numeric `days` is rejected (400); out-of-range values are clamped to 1..90.
  days: z.coerce
    .number()
    .int()
    .transform((n) => Math.min(90, Math.max(1, n)))
    .default(7),
});

export async function statsRoutes(app: FastifyInstance) {
  app.get("/stats", async () => {
    return statsRepository.getOverview();
  });

  app.get("/stats/ai-latency", async () => {
    return aiRequestLatencyRepository.getModelLatencySummary();
  });

  app.get("/stats/request-timings", async (request) => {
    const { days } = daysQuerySchema.parse(request.query);
    const byDay = await requestTimingRepository.getSegmentSummaryByDay(days);
    const byModel = await requestTimingRepository.getSegmentSummaryByModel(days);
    return { byDay, byModel };
  });

  app.get("/stats/language-detection", async (request) => {
    const { days } = daysQuerySchema.parse(request.query);
    const byDay = await languageDetectionRepository.getSummaryByDay(days);
    const outcome = await languageDetectionRepository.getSummaryByOutcome(days);
    return { byDay, outcome };
  });

  // Onboarding funnel (Task 72): users by furthest step reached, split by completion.
  app.get("/stats/onboarding-funnel", async () => userRepository.getOnboardingFunnel());

  /**
   * Product metrics: the purchase funnel and what people do with the product.
   *
   * The window is capped at the retention horizon rather than the usual 90 —
   * asking for 90 days of a table pruned at 30 returns a third of a window and
   * reads as a collapse in usage.
   */
  app.get("/stats/product-metrics", async (request) => {
    const { days: requested } = daysQuerySchema.parse(request.query);
    const days = Math.min(requested, PRODUCT_EVENT_RETENTION_DAYS);

    const [totals, breakdown, byDay] = await Promise.all([
      productEventRepository.getTotals(days),
      productEventRepository.getBreakdown(
        [
          "paywall.shown",
          "plan.selected",
          "plan.confirmed",
          "feature.used",
          "feature.locked",
          "limit.reached",
          "command.used",
          "mode.switched",
        ],
        days,
      ),
      productEventRepository.getFunnelByDay(days),
    ]);

    return { days, retentionDays: PRODUCT_EVENT_RETENTION_DAYS, totals, breakdown, byDay };
  });

  /** Every feature with its uses and its AI spending. One that nobody touched is in the list too: that is an answer. */
  app.get("/stats/features", async (request) => {
    const overview = await featureStatsRepository.overview(featureFilter(request.query));
    const seen = new Set(overview.features.map((row) => row.key));
    const untouched = PRODUCT_FEATURES.filter((key) => !seen.has(key)).map(emptyFeatureStats);
    return { ...overview, features: [...overview.features, ...untouched] };
  });

  app.get<{ Params: { feature: string } }>("/stats/features/:feature", async (request) =>
    featureStatsRepository.detail(request.params.feature, featureFilter(request.query)),
  );

  /** Who spends what: everybody of the period, split by feature. */
  app.get("/stats/people", async (request) => featureStatsRepository.byPerson(featureFilter(request.query)));

  /** One person's counters as they stand now, whatever period the page shows. */
  app.get("/stats/people/:id/limits", async (request, reply) => {
    const { id } = personParamsSchema.parse(request.params);
    const user = await userRepository.findById(id);
    if (!user) return reply.status(404).send({ error: "User not found" });
    return readLimitUse(limitDeps(), user);
  });

  /** Every game and learning mode: its funnel, how the words went, and the mistakes. Kept for good, so a year is a fair window. */
  app.get("/stats/practice", async (request) => {
    const { days } = practiceQuerySchema.parse(request.query);
    const [steps, answers, missedWords, mistakeKinds] = await Promise.all([
      practiceStatsRepository.steps(days),
      practiceStatsRepository.answers(days),
      practiceStatsRepository.missedWords(days),
      practiceStatsRepository.mistakeKinds(days),
    ]);
    return { days, steps, answers, missedWords, mistakeKinds };
  });

  app.get("/stats/dictionary-lookups", async (request) => {
    const querySchema = z.object({
      page: z.string().optional(),
      limit: z.string().optional(),
      days: z.string().optional(),
    });
    const parsed = querySchema.parse(request.query);
    const rawPage = parsed.page ? Number.parseInt(parsed.page, 10) : 1;
    const rawLimit = parsed.limit ? Number.parseInt(parsed.limit, 10) : 50;
    const rawDays = parsed.days ? Number.parseInt(parsed.days, 10) : 7;
    const page = Number.isNaN(rawPage) ? 1 : Math.max(1, rawPage);
    const limit = Number.isNaN(rawLimit) ? 50 : Math.max(1, Math.min(200, rawLimit));
    const days = Number.isNaN(rawDays) ? 7 : Math.max(1, Math.min(90, rawDays));

    const [logPage, summary] = await Promise.all([
      dictionaryLookupLogRepository.listRecent(page, limit),
      dictionaryLookupLogRepository.getSummary(days),
    ]);

    return {
      ...logPage,
      summary,
    };
  });

  app.get("/stats/user-request-counts", async (request) => {
    const querySchema = z.object({
      days: z.string().optional(),
    });
    const parsed = querySchema.parse(request.query);
    const rawDays = parsed.days ? Number.parseInt(parsed.days, 10) : 30;
    const days = Number.isNaN(rawDays) ? 30 : Math.max(1, Math.min(90, rawDays));

    const rows = await userRequestCountRepository.getUserRequestCountsByDay(days);

    const daysArray: string[] = [];
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    for (let i = 0; i < days; i++) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      daysArray.push(d.toISOString().slice(0, 10));
    }
    const visibleDays = new Set(daysArray);

    const userMap = new Map<
      number,
      {
        userId: number;
        username: string | null;
        telegramId: number | null;
        subscriptionPlan: string;
        counts: Record<string, number>;
        total: number;
      }
    >();

    for (const row of rows) {
      if (!visibleDays.has(row.day)) {
        continue;
      }
      let user = userMap.get(row.userId);
      if (!user) {
        user = {
          userId: row.userId,
          username: row.username,
          telegramId: row.telegramId,
          subscriptionPlan: row.subscriptionPlan,
          counts: {},
          total: 0,
        };
        userMap.set(row.userId, user);
      }
      user.counts[row.day] = row.count;
      user.total += row.count;
    }

    const usersList = Array.from(userMap.values()).sort((a, b) => b.total - a.total);

    return {
      days: daysArray,
      users: usersList,
    };
  });
}
