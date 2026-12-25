/**
 * What happens as a promo code's (or an admin's) access runs out. Quiet on purpose, see
 * `packages/core/src/modules/promo/promo.ts`: someone who studies a lot gets two more weeks once,
 * someone who used it is told once a few days ahead, everyone else hears nothing. Closing itself
 * needs no job: access is judged by its date.
 */
import { momentumRepository, notificationDeliveryRepository } from "@polyglot/adapter-db";
import {
  addDays,
  decideGrantAction,
  defaultFeatureAccess,
  describeEnding,
  type EndingGrant,
  errorFields,
  type FeatureGrant,
  formatLongDate,
  GRANT_ACTIVITY_DAYS,
  GRANT_NOTICE_DAYS,
  isSupported,
  logEvent,
  type MomentumRepository,
  newTraceId,
  runWithTrace,
  type ServiceContainer,
  type SupportedLang,
  t,
} from "@polyglot/core";
import type { Api, RawApi } from "grammy";
import cron from "node-cron";
import { featureNames } from "../commands/promo.js";
import { notificationCounter } from "../metrics.js";
import { logDelivery, type NotificationDeliveryLog } from "../notifications/delivery-log.js";
import { buildUpgradeKeyboard } from "../scenes/helpers/subscription.helper.js";
import { isPermanentDeliveryFailure } from "../utils/telegram-errors.js";

/** Right after the trial sweep, so a database that sleeps is woken once for both. */
const GRANT_SWEEP_CRON = "22 10 * * *";

let sweepTask: cron.ScheduledTask | null = null;

export type GrantSweepServices = Pick<
  ServiceContainer,
  "promoRepository" | "productEventRepository" | "featureAccess" | "settings"
> & {
  userRepository: Pick<ServiceContainer["userRepository"], "findById" | "getSettings" | "getTelegramIdById">;
  momentumRepository: Pick<MomentumRepository, "countEventsSince">;
  notificationDeliveryRepository: NotificationDeliveryLog;
};

interface Reader {
  /** Null: not reachable in Telegram, or asked not to be written to. */
  chatId: number | null;
  lang: SupportedLang;
  timeZone: string | undefined;
}

async function findReader(services: GrantSweepServices, userId: number): Promise<Reader> {
  const [telegramId, settings] = await Promise.all([
    services.userRepository.getTelegramIdById(userId),
    services.userRepository.getSettings(userId),
  ]);
  const lang = settings?.interfaceLang ?? "en";
  return {
    chatId: settings?.notificationEnabled === false ? null : telegramId,
    lang: isSupported(lang) ? lang : "en",
    timeZone: settings?.timezone,
  };
}

function endingText(ending: EndingGrant, { lang, timeZone }: Reader): string {
  return [
    t("web.promo.kept", lang),
    t("web.promo.ending", lang, {
      date: formatLongDate(ending.expiresAt, lang, timeZone),
      features: ending.plan ?? featureNames(ending.features, lang),
      uses: ending.uses,
    }),
    ...(ending.planLabel ? [t("web.promo.keepWithPlan", lang, { plan: ending.planLabel })] : []),
  ].join("\n\n");
}

/** True when the message arrived; false when this chat can never take it. A passing failure throws. */
async function deliver(
  api: Pick<Api<RawApi>, "sendMessage">,
  services: GrantSweepServices,
  userId: number,
  chatId: number,
  text: string,
  lang: SupportedLang | null,
): Promise<boolean> {
  let messageId: number;
  try {
    const sent = await api.sendMessage(chatId, text, lang ? { reply_markup: buildUpgradeKeyboard(lang) } : {});
    messageId = sent.message_id;
  } catch (err) {
    if (!isPermanentDeliveryFailure(err)) throw err;
    return false;
  }
  await logDelivery(services.notificationDeliveryRepository, {
    userId,
    kind: "feature_grant",
    text,
    telegramMessageId: messageId,
  });
  return true;
}

async function handleOne(
  api: Pick<Api<RawApi>, "sendMessage">,
  services: GrantSweepServices,
  grant: FeatureGrant & { expiresAt: Date },
  now: Date,
): Promise<void> {
  const user = await services.userRepository.findById(grant.userId);
  if (!user?.isActive) return;
  const ending = await describeEnding(
    {
      promo: services.promoRepository,
      featureAccess: services.featureAccess ?? defaultFeatureAccess,
      settings: services.settings,
      productEvents: services.productEventRepository,
    },
    user,
    grant,
    now,
  );
  const action = decideGrantAction({
    grant,
    now,
    closing: ending.features,
    uses: ending.uses,
    wordsSaved: await services.momentumRepository.countEventsSince(user.id, "save", addDays(now, -GRANT_ACTIVITY_DAYS)),
  });
  if (action.kind === "skip") return;
  const reader = await findReader(services, user.id);

  if (action.kind === "extend") {
    // The date moves first: a promise that never reached the database would be broken two weeks early.
    await services.promoRepository.extend(grant.id, action.expiresAt, now);
    logEvent("promo.extended", { userId: user.id, code: grant.promoCode });
    if (reader.chatId === null) return;
    const text = t("promoExtended", reader.lang, {
      date: formatLongDate(action.expiresAt, reader.lang, reader.timeZone),
      features: ending.plan ?? featureNames(ending.features, reader.lang),
    });
    await deliver(api, services, user.id, reader.chatId, text, null);
    notificationCounter.inc({ status: "grant_extended" });
    return;
  }

  const told =
    reader.chatId !== null &&
    (await deliver(api, services, user.id, reader.chatId, endingText(ending, reader), reader.lang));
  // Marked even when Telegram cannot reach them: the Plan page shows the date, and nothing else speaks of it.
  await services.promoRepository.markNoticed(grant.id, now);
  notificationCounter.inc({ status: told ? "grant_ending" : "grant_ending_unreachable" });
  logEvent("promo.ending_announced", { userId: user.id, code: grant.promoCode, where: told ? "telegram" : "nowhere" });
}

/** One failure must not cost the others their message; without `noticed_at` the grant is tried again tomorrow. */
export async function runGrantEndingSweep(
  api: Pick<Api<RawApi>, "sendMessage">,
  services: GrantSweepServices,
  now: Date = new Date(),
): Promise<void> {
  const grants = await services.promoRepository.findEndingBetween(now, addDays(now, GRANT_NOTICE_DAYS));
  for (const grant of grants) {
    const { expiresAt } = grant;
    if (!expiresAt) continue;
    await runWithTrace(
      { traceId: newTraceId(), source: "cron", jobName: "grant_ending", userId: grant.userId },
      async () => {
        try {
          await handleOne(api, services, { ...grant, expiresAt }, now);
        } catch (err) {
          notificationCounter.inc({ status: "grant_failed" });
          logEvent("promo.ending_failed", errorFields(err), "warn");
        }
      },
    );
  }
}

export function wireGrantEnding(api: Api<RawApi>, services: ServiceContainer): void {
  if (sweepTask) return;
  const deps = { ...services, momentumRepository, notificationDeliveryRepository };
  sweepTask = cron.schedule(GRANT_SWEEP_CRON, () => {
    void runGrantEndingSweep(api, deps).catch((err) => logEvent("promo.sweep_failed", errorFields(err), "error"));
  });
}

export function stopGrantEnding(): void {
  sweepTask?.stop();
  sweepTask = null;
}
