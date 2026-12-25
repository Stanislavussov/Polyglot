import type { Server } from "node:http";
import { type RunnerHandle, run } from "@grammyjs/runner";
import { closeDb, getAllLangs, loadLanguageCache } from "@polyglot/adapter-db";
import { stopScheduler } from "@polyglot/adapter-notifications";
import { logger, setLogger } from "@polyglot/core";
import { botEnvSchema, ConfigError, loadConfig } from "@polyglot/infra";
import { stopAiCreditPoll, wireAiCreditPoll } from "./ai-credit.wiring.js";
import { createPolyglotBot, installBotCommands } from "./bot-factory.js";
import { createContainer } from "./container.js";
import { createTalkReviewDelivery } from "./conversation/talk-review.wiring.js";
import { createFriendWordDelivery } from "./friends/friend-word.wiring.js";
import { setRunnerHandle } from "./liveness-state.js";
import { closeMetricsServer, startMetricsServer } from "./metrics.js";
import { stopProgressClose, wireProgressClose } from "./momentum/progress-close.wiring.js";
import { wireNotificationScheduler } from "./notifications/notification.wiring.js";
import { notificationSchedule } from "./notifications/notification-schedule.js";
import { stopActivationNudge, wireActivationNudge } from "./onboarding/activation-nudge.wiring.js";
import { runPendingAnnouncements } from "./release-announcement.wiring.js";
import { stopTelemetryRetention, wireTelemetryRetention } from "./retention.wiring.js";
import { createPostgresSessionStorage } from "./session-storage.js";
import { createGracefulShutdown } from "./shutdown.js";
import { stopGrantEnding, wireGrantEnding } from "./subscriptions/grant-ending.wiring.js";
import { stopTrialLifecycle, wireTrialLifecycle } from "./subscriptions/trial-lifecycle.wiring.js";
import { deliverTestAccountLinks } from "./test-accounts/test-account-link.wiring.js";
import { linkableWebOrigin } from "./utils/web-app-origin.js";

function loadBotConfig(): ReturnType<typeof loadConfig<typeof botEnvSchema>> {
  try {
    return loadConfig(botEnvSchema);
  } catch (err) {
    if (err instanceof ConfigError) {
      logger.error({ issues: err.issues }, "Invalid environment variables");
      process.exit(1);
    }
    throw err;
  }
}

const config = loadBotConfig();

setLogger(logger);

const services = createContainer();

const bot = createPolyglotBot({
  token: config.BOT_TOKEN,
  sessionStorage: createPostgresSessionStorage(),
  services,
  webAppOrigin: config.WEB_APP_ORIGIN,
});

let runner: RunnerHandle | null = null;
let metricsServer: Server | null = null;

/**
 * Hard deadline for graceful shutdown (B12). If cleanup outruns this the process
 * force-exits rather than lingering until the orchestrator sends SIGKILL.
 */
const SHUTDOWN_DEADLINE_MS = 10_000;

function setupGracefulShutdown(): void {
  const shutdown = createGracefulShutdown({
    steps: [
      { name: "scheduler", run: () => stopScheduler() },
      { name: "telemetryRetention", run: () => stopTelemetryRetention() },
      { name: "activationNudge", run: () => stopActivationNudge() },
      { name: "trialLifecycle", run: () => stopTrialLifecycle() },
      { name: "grantEnding", run: () => stopGrantEnding() },
      { name: "progressClose", run: () => stopProgressClose() },
      { name: "aiCreditPoll", run: () => stopAiCreditPoll() },
      {
        name: "runner",
        run: async () => {
          if (runner?.isRunning()) await runner.stop();
        },
      },
      { name: "metricsServer", run: () => closeMetricsServer(metricsServer) },
      { name: "db", run: () => closeDb() },
    ],
    deadlineMs: SHUTDOWN_DEADLINE_MS,
    logger,
    forceExit: (code) => process.exit(code),
  });

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

async function main(): Promise<void> {
  setupGracefulShutdown();

  // Loads the `languages` table straight into the core registry (the single
  // source of truth); the getters delegate to it (Fable T21/A3).
  await loadLanguageCache();
  // An empty registry is not a degraded start, it is a broken one: every flag and
  // language label on every card resolves through it, so the bot would serve
  // `🔤`-labelled cards to everyone while logging nothing at all. Fail here, where
  // the cause is still visible.
  if (getAllLangs().length === 0) {
    throw new Error("Language registry is empty after loadLanguageCache() — the `languages` table returned no rows");
  }
  logger.info({ count: getAllLangs().length }, "Language registry loaded from DB");

  await installBotCommands(bot);

  const webAppOrigin = linkableWebOrigin(config.WEB_APP_ORIGIN);
  const deliverTalkReviews = createTalkReviewDelivery(bot.api, services, webAppOrigin);
  const deliverFriendWords = createFriendWordDelivery(bot.api, services, webAppOrigin);
  const sweepWhileDatabaseAwake = async (): Promise<void> => {
    await Promise.all([deliverTalkReviews(), deliverFriendWords(), runPendingAnnouncements(bot.api)]);
  };
  await wireNotificationScheduler(bot.api, sweepWhileDatabaseAwake);
  wireTelemetryRetention();
  wireActivationNudge(bot.api);
  wireTrialLifecycle(bot.api);
  wireGrantEnding(bot.api, services);
  wireProgressClose(services.progressService);
  wireAiCreditPoll();
  // Startup has just read the database, so whatever queued up during the deploy goes out now.
  void sweepWhileDatabaseAwake();
  metricsServer = startMetricsServer({
    signals: {
      "notification-schedule": () => notificationSchedule.invalidate(),
      "talk-review": () => void deliverTalkReviews(),
      "friend-word": () => void deliverFriendWords(),
      "test-account-link": () => void deliverTestAccountLinks({ services, api: bot.api, webAppOrigin }),
    },
  });

  logger.info({ sessionStorage: "postgres", languageCacheReady: true, pollingMode: "long-polling" }, "Starting bot");
  await bot.init();
  runner = run(bot);
  // Publish the handle so /livez can detect a silently-dead runner (Phase 1a).
  setRunnerHandle(runner);
  // botUsername (not the redacted `username` PII path): this is the bot's own handle.
  logger.info({ botUsername: bot.botInfo.username, id: bot.botInfo.id }, "Bot started (concurrent runner)");
}

main().catch((err) => {
  logger.error({ err }, "Failed to start bot");
  process.exit(1);
});
